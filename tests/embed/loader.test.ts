import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The loader is plain ES5 that runs on a customer's page, so it is exercised
 * the way the browser runs it: evaluated with a real `<script>` as
 * `document.currentScript`.
 */
const LOADER = readFileSync("public/embed.js", "utf8");
const WIDGET_ORIGIN = "https://widget.example";

declare global {
  interface Window {
    DreWidget?: {
      open: () => void;
      close: () => void;
      destroy: () => void;
      setContext?: (context: Record<string, unknown>) => void;
      onNavigate?: (fn: ((path: string) => unknown) | null) => void;
      hide?: () => void;
      show?: () => void;
    };
  }
}

function run(attributes: Record<string, string | null> = {}): HTMLScriptElement {
  const script = document.createElement("script");
  script.src = `${WIDGET_ORIGIN}/embed.js`;
  const defaults: Record<string, string | null> = { "data-embed-key": "pk_dre_7f3a91c4" };
  for (const [name, value] of Object.entries({ ...defaults, ...attributes })) {
    if (value !== null) script.setAttribute(name, value);
  }
  document.head.appendChild(script);

  Object.defineProperty(document, "currentScript", { value: script, configurable: true });
  new Function(LOADER)();
  Object.defineProperty(document, "currentScript", { value: null, configurable: true });
  return script;
}

function frame(): HTMLIFrameElement | null {
  return document.querySelector("iframe");
}

/** The widget's half of the conversation. */
function fromWidget(data: unknown, origin = WIDGET_ORIGIN): void {
  const event = new MessageEvent("message", { data, origin });
  Object.defineProperty(event, "source", { value: frame()?.contentWindow });
  window.dispatchEvent(event);
}

function widgetMessage(type: string, extra: Record<string, unknown> = {}) {
  return { source: "dre-widget", v: 1, type, ...extra };
}

beforeEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  delete window.DreWidget;
  window.innerWidth = 1280;
  window.innerHeight = 900;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("mounting", () => {
  it("injects exactly one iframe pointing at the embed document", () => {
    run();
    const iframe = frame();
    expect(iframe).not.toBeNull();
    expect(iframe!.src).toBe(
      `${WIDGET_ORIGIN}/embed/pk_dre_7f3a91c4?o=${encodeURIComponent(window.location.origin)}`,
    );
  });

  it("grants the microphone to the frame, without which a call cannot work", () => {
    run();
    expect(frame()!.getAttribute("allow")).toContain("microphone");
    expect(frame()!.getAttribute("allow")).toContain("autoplay");
  });

  it("derives the widget origin from its own script src", () => {
    const script = document.createElement("script");
    script.src = "https://cdn.other.example/embed.js";
    script.setAttribute("data-embed-key", "pk_dre_7f3a91c4");
    document.head.appendChild(script);
    Object.defineProperty(document, "currentScript", { value: script, configurable: true });
    new Function(LOADER)();
    expect(frame()!.src.startsWith("https://cdn.other.example/embed/")).toBe(true);
  });

  it("starts collapsed, at the corner, above the page", () => {
    run();
    const style = frame()!.style;
    expect(style.width).toBe("96px");
    expect(style.height).toBe("96px");
    expect(style.position).toBe("fixed");
    expect(style.bottom).toBe("0px");
    expect(style.right).toBe("0px");
  });

  it("honours data-position", () => {
    run({ "data-position": "bottom-left" });
    expect(frame()!.style.left).toBe("0px");
    expect(frame()!.style.right).toBe("auto");
  });

  it("mounts nothing and says why when the key is missing", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    run({ "data-embed-key": null });
    expect(frame()).toBeNull();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("data-embed-key"));
  });

  it("ignores a second copy of the tag", () => {
    run();
    run();
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
  });
});

describe("resizing", () => {
  it("expands when the widget asks for room", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.width).toBe("480px");
    expect(frame()!.style.height).toBe("760px");
  });

  it("takes the whole screen on a phone", () => {
    window.innerWidth = 390;
    window.innerHeight = 640;
    run();
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.width).toBe("390px");
  });

  it("keeps a desktop panel inside a short viewport", () => {
    window.innerWidth = 1280;
    window.innerHeight = 700;
    run();
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    // The panel wants 760px tall; a 700px viewport leaves it 32px of margin.
    expect(frame()!.style.height).toBe("668px");
    expect(frame()!.style.width).toBe("480px");
  });

  it("makes room for the permission notice", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "notice" }));
    expect(frame()!.style.height).toBe("200px");
  });

  it("falls back to collapsed for an unknown layout", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "enormous" }));
    expect(frame()!.style.width).toBe("96px");
  });

  it("re-measures when the viewport changes", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    window.innerWidth = 360;
    window.innerHeight = 600;
    window.dispatchEvent(new Event("resize"));
    expect(frame()!.style.width).toBe("360px");
  });
});

describe("message hygiene", () => {
  it.each([
    ["a foreign origin", widgetMessage("resize", { layout: "expanded" }), "https://attacker.example"],
    ["a foreign source tag", { source: "evil", v: 1, type: "resize", layout: "expanded" }, WIDGET_ORIGIN],
    ["a future version", { source: "dre-widget", v: 2, type: "resize", layout: "expanded" }, WIDGET_ORIGIN],
    ["a string payload", "resize", WIDGET_ORIGIN],
    ["null", null, WIDGET_ORIGIN],
  ])("ignores %s", (_label, data, origin) => {
    run();
    fromWidget(data, origin as string);
    expect(frame()!.style.width).toBe("96px");
  });
});

describe("the host API", () => {
  it("exposes open, close and destroy", () => {
    run();
    expect(typeof window.DreWidget?.open).toBe("function");
    expect(typeof window.DreWidget?.close).toBe("function");
    expect(typeof window.DreWidget?.destroy).toBe("function");
  });

  it("queues requests made before the widget is ready, then sends them", () => {
    run();
    const post = vi.fn();
    Object.defineProperty(frame()!, "contentWindow", {
      value: { postMessage: post },
      configurable: true,
    });

    window.DreWidget!.open();
    expect(post).not.toHaveBeenCalled();

    fromWidget(widgetMessage("ready"));
    expect(post).toHaveBeenCalledWith(
      { source: "dre-host", v: 1, type: "open" },
      WIDGET_ORIGIN,
    );
  });

  it("removes the frame and itself on destroy", () => {
    run();
    window.DreWidget!.destroy();
    expect(frame()).toBeNull();
    expect(window.DreWidget).toBeUndefined();
  });

  it("relays a widget error to the console rather than throwing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    run();
    fromWidget(widgetMessage("error", { message: "mic blocked" }));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("mic blocked"));
  });
});

describe("the handshake race", () => {
  /**
   * The frame's `load` event and React mounting inside it race, and either can
   * win. Both orderings must end with exactly one hello.
   */
  it("greets when the widget announces itself", () => {
    run();
    const post = vi.fn();
    Object.defineProperty(frame()!, "contentWindow", {
      value: { postMessage: post },
      configurable: true,
    });

    fromWidget(widgetMessage("ready"));
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: "hello" }),
      WIDGET_ORIGIN,
    );
    expect(post.mock.calls.filter((call) => call[0].type === "hello")).toHaveLength(1);
  });

  it("greets again whenever the widget announces itself", () => {
    run();
    const post = vi.fn();
    Object.defineProperty(frame()!, "contentWindow", {
      value: { postMessage: post },
      configurable: true,
    });

    // The hello sent on `load` is usually said before React has mounted a
    // listener inside the frame, so a second `ready` must be answered too.
    fromWidget(widgetMessage("ready"));
    fromWidget(widgetMessage("ready"));
    expect(post.mock.calls.filter((call) => call[0].type === "hello")).toHaveLength(2);
  });

  it("does not greet in response to anything but ready", () => {
    run();
    const post = vi.fn();
    Object.defineProperty(frame()!, "contentWindow", {
      value: { postMessage: post },
      configurable: true,
    });

    fromWidget(widgetMessage("resize", { layout: "collapsed" }));
    fromWidget(widgetMessage("error", { message: "x" }));
    expect(post).not.toHaveBeenCalled();
  });

  it("tells the widget how big the host page is", () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;
    run();
    const post = vi.fn();
    Object.defineProperty(frame()!, "contentWindow", {
      value: { postMessage: post },
      configurable: true,
    });

    fromWidget(widgetMessage("ready"));
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ viewport: { width: 1440, height: 900 } }),
      WIDGET_ORIGIN,
    );
  });

  it("passes the embedder's user id along with the greeting", () => {
    run({ "data-user-id": "customer-42" });
    const post = vi.fn();
    Object.defineProperty(frame()!, "contentWindow", {
      value: { postMessage: post },
      configurable: true,
    });

    fromWidget(widgetMessage("ready"));
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: "hello", userId: "customer-42" }),
      WIDGET_ORIGIN,
    );
  });
});

describe("page context and navigation", () => {
  function sent(): unknown[] {
    return vi.mocked(frame()!.contentWindow!.postMessage).mock.calls.map((call) => call[0]);
  }
  function ready() {
    vi.spyOn(frame()!.contentWindow!, "postMessage");
    fromWidget(widgetMessage("ready"));
  }

  it("says where the visitor is, and says it again when the widget announces itself", () => {
    run();
    window.DreWidget!.setContext!({ lang: "fr", pageTitle: "Accueil", pagePath: "/fr", extra: "dropped" });
    ready();
    expect(sent()).toContainEqual({
      source: "dre-host", v: 1, type: "context",
      context: { lang: "fr", pageTitle: "Accueil", pagePath: "/fr" },
    });
  });

  it("answers a navigate with what the page's handler did", async () => {
    run();
    ready();
    const opened: string[] = [];
    window.DreWidget!.onNavigate!((path) => { opened.push(path); return true; });
    fromWidget(widgetMessage("navigate", { id: "n1", path: "/en/workspace" }));
    await vi.waitFor(() =>
      expect(sent()).toContainEqual({ source: "dre-host", v: 1, type: "navigated", id: "n1", ok: true, result: "opened" }),
    );
    expect(opened).toEqual(["/en/workspace"]);
  });

  it("says no to a navigate when the page has no handler, and ignores one from elsewhere", async () => {
    run();
    ready();
    fromWidget(widgetMessage("navigate", { id: "n2", path: "/en" }));
    await vi.waitFor(() => expect(sent()).toContainEqual(expect.objectContaining({ type: "navigated", id: "n2", ok: false })));

    const handler = vi.fn(() => true);
    window.DreWidget!.onNavigate!(handler);
    fromWidget(widgetMessage("navigate", { id: "n3", path: "/en" }), "https://evil.example");
    await Promise.resolve();
    expect(handler).not.toHaveBeenCalled();
  });

  it("hides and shows the widget, ending a call on hide", () => {
    run();
    ready();
    window.DreWidget!.hide!();
    expect(frame()!.style.display).toBe("none");
    expect(sent()).toContainEqual(expect.objectContaining({ type: "close" }));
    window.DreWidget!.show!();
    expect(frame()!.style.display).toBe("");
  });
});

describe("tall panel", () => {
  it("opens as a side panel the full height of the window with data-panel=tall", () => {
    window.innerHeight = 1100;
    run({ "data-panel": "tall" });
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.width).toBe("480px");
    expect(frame()!.style.height).toBe("1068px");
  });

  it("shows a shimmering stand-in from open() until the panel is open, while the frame is loading", () => {
    window.innerHeight = 1100;
    run({ "data-panel": "tall" });
    const standIn = document.querySelector<HTMLElement>(".dre-ph")!;
    expect(standIn.style.opacity).not.toBe("1");
    (window.DreWidget as unknown as { open: () => void }).open();
    expect(standIn.style.opacity).toBe("1");
    expect(standIn.style.height).toBe("1036px");
    fromWidget(widgetMessage("ready"));
    expect(standIn.style.opacity).toBe("1");
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(standIn.style.opacity).toBe("0");
  });

  it("shows no stand-in once the frame is ready: the panel opens at once", () => {
    run({ "data-panel": "tall" });
    fromWidget(widgetMessage("ready"));
    const standIn = document.querySelector<HTMLElement>(".dre-ph")!;
    (window.DreWidget as unknown as { open: () => void }).open();
    expect(standIn.style.opacity).not.toBe("1");
  });

  it("opens and closes the frame at once, without growing it", () => {
    run({ "data-panel": "tall" });
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.transition).toBe("none");
  });

  it("stops the tall panel below the page's top bar (data-top, setTop)", () => {
    window.innerHeight = 1100;
    run({ "data-panel": "tall", "data-top": "96" });
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    // The panel sits 16px inside the frame, so its top is at 96px.
    expect(frame()!.style.height).toBe(1100 - 80 + "px");
    (window.DreWidget as unknown as { setTop: (top: number) => void }).setTop(0);
    expect(frame()!.style.height).toBe(1100 - 32 + "px");
  });
});

describe("no launcher", () => {
  it("keeps the closed widget invisible with data-launcher=none, and shows it open", () => {
    run({ "data-launcher": "none" });
    expect(frame()!.style.visibility).toBe("hidden");
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.visibility).toBe("");
    fromWidget(widgetMessage("resize", { layout: "collapsed" }));
    expect(frame()!.style.visibility).toBe("hidden");
  });

  it("tells the page when the widget opens and closes", () => {
    run();
    const changes: boolean[] = [];
    (window.DreWidget as unknown as { onOpenChange: (fn: (open: boolean) => void) => void }).onOpenChange((open) => changes.push(open));
    fromWidget(widgetMessage("opened"));
    fromWidget(widgetMessage("closed"));
    expect(changes).toEqual([true, false]);
  });
});

describe("moving and resizing", () => {
  function place(rect: { left: number; top: number; width: number; height: number }) {
    vi.spyOn(frame()!, "getBoundingClientRect").mockReturnValue({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) } as DOMRect);
  }

  it("moves the mini player where it is dragged, kept inside the window", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "mini" }));
    expect(frame()!.style.width).toBe("232px");
    place({ left: 1048, top: 572, width: 232, height: 328 });
    fromWidget(widgetMessage("drag", { mode: "move", phase: "start", dx: 0, dy: 0 }));
    fromWidget(widgetMessage("drag", { mode: "move", phase: "move", dx: -400, dy: -200 }));
    expect(frame()!.style.left).toBe("648px");
    expect(frame()!.style.top).toBe("372px");
    fromWidget(widgetMessage("drag", { mode: "move", phase: "end", dx: -5000, dy: 0 }));
    expect(frame()!.style.left).toBe("0px");
  });

  it("resizes the open panel from its top-left corner, within limits", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    place({ left: 800, top: 140, width: 480, height: 760 });
    fromWidget(widgetMessage("drag", { mode: "resize", phase: "start", dx: 0, dy: 0 }));
    fromWidget(widgetMessage("drag", { mode: "resize", phase: "move", dx: -100, dy: 300 }));
    expect(frame()!.style.width).toBe("580px");
    expect(frame()!.style.height).toBe("480px");
    fromWidget(widgetMessage("drag", { mode: "resize", phase: "end", dx: -100, dy: 300 }));
    // The size it was left at is kept the next time the panel opens.
    fromWidget(widgetMessage("resize", { layout: "collapsed" }));
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.width).toBe("580px");
  });

  it("puts a moved player back in the corner when the panel opens again", () => {
    run();
    fromWidget(widgetMessage("resize", { layout: "mini" }));
    place({ left: 1048, top: 572, width: 232, height: 328 });
    fromWidget(widgetMessage("drag", { mode: "move", phase: "move", dx: -100, dy: -100 }));
    fromWidget(widgetMessage("resize", { layout: "expanded" }));
    expect(frame()!.style.left).toBe("auto");
    expect(frame()!.style.right).toBe("0px");
  });
});
