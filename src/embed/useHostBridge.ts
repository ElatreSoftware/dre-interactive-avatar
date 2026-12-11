"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  isHostMessage,
  type PageContext,
  widgetMessage,
  type WidgetLayout,
  type DragMode,
  type DragPhase,
  type WidgetMessage,
} from "./protocol";

/**
 * What the host page can ask for.
 *
 * These arrive as calls rather than as state: an open request is an event from
 * an external system, and routing it through state and an effect would make
 * React re-render its way to an action it could simply have taken.
 */
export interface HostHandlers {
  onOpenRequest?: () => void;
  onCloseRequest?: () => void;
  /** The host said where the visitor is now. */
  onContext?: (context: PageContext) => void;
}

/** How long the host has to answer a navigate before the agent hears that it did not. */
const NAVIGATE_TIMEOUT_MS = 8_000;

export interface HostBridge {
  /** The origin that framed us, learned from `event.origin` — browser-set, unforgeable. */
  parentOrigin: string | null;
  /** An opaque id the embedder attached to this visitor, if any. */
  userId: string | null;
  /** The host page's viewport, which only the host can measure for us. */
  hostViewport: { width: number; height: number } | null;
  /** Tell the host how much room the widget needs. */
  reportLayout: (layout: WidgetLayout) => void;
  /** A move or resize the host carries out on the frame. */
  reportDrag: (mode: DragMode, phase: DragPhase, dx: number, dy: number) => void;
  /** Tell the host the call opened or closed, for its own analytics. */
  reportOpen: (isOpen: boolean) => void;
  /** Report a failure the host may want to log. */
  reportError: (message: string) => void;
  /** Ask the host to open one of its pages; resolves with what it says it did. */
  /** section: the title of a part of that page to open and show (the host decides how). */
  requestNavigate: (path: string, section?: string) => Promise<{ ok: boolean; result: string }>;
}

/**
 * The iframe half of the bridge.
 *
 * The parent origin is taken from `event.origin` rather than from anything in
 * the message body: the browser sets it, and no script can lie about it. Every
 * reply then goes back to exactly that origin.
 */
export function useHostBridge(
  knownParentOrigin?: string,
  handlers: HostHandlers = {},
): HostBridge {
  const [parentOrigin, setParentOrigin] = useState<string | null>(knownParentOrigin ?? null);
  const [userId, setUserId] = useState<string | null>(null);
  const [hostViewport, setHostViewport] = useState<{ width: number; height: number } | null>(null);
  const originRef = useRef<string | null>(knownParentOrigin ?? null);
  const pendingNavigations = useRef(new Map<string, (answer: { ok: boolean; result: string }) => void>());

  // Held in a ref so the listener is registered once and still calls the
  // latest handlers.
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  const post = useCallback((message: WidgetMessage) => {
    const target = originRef.current;
    if (!target || typeof window === "undefined" || window.parent === window) return;
    window.parent.postMessage(message, target);
  }, []);

  useEffect(() => {
    function handle(event: MessageEvent) {
      if (event.source !== window.parent) return;
      if (!isHostMessage(event.data)) return;

      switch (event.data.type) {
        case "hello": {
          originRef.current = event.origin;
          setParentOrigin(event.origin);
          if (typeof event.data.userId === "string") setUserId(event.data.userId);
          const viewport = event.data.viewport;
          if (
            viewport &&
            typeof viewport.width === "number" &&
            typeof viewport.height === "number"
          ) {
            setHostViewport({ width: viewport.width, height: viewport.height });
          }
          // Deliberately *not* answered with `ready`. The host greets again
          // whenever it hears `ready`, so replying here would be an infinite
          // exchange of pleasantries. `ready` is announced once, on mount.
          break;
        }
        case "open":
          handlersRef.current.onOpenRequest?.();
          break;
        case "close":
          handlersRef.current.onCloseRequest?.();
          break;
        case "context": {
          const raw = event.data.context;
          if (typeof raw !== "object" || raw === null) break;
          const context: PageContext = {};
          for (const key of ["lang", "pageTitle", "pagePath"] as const) {
            if (typeof raw[key] === "string") context[key] = raw[key].slice(0, 300);
          }
          handlersRef.current.onContext?.(context);
          break;
        }
        case "navigated": {
          const { id, ok, result } = event.data;
          const resolve = pendingNavigations.current.get(id);
          if (!resolve) break;
          pendingNavigations.current.delete(id);
          resolve({ ok: ok === true, result: typeof result === "string" ? result.slice(0, 300) : ok ? "opened" : "not opened" });
          break;
        }
      }
    }

    window.addEventListener("message", handle);

    // Announce ourselves rather than waiting to be spoken to: the frame's
    // `load` event fires before React mounts this listener, so the host's
    // first hello is usually said to nobody. Hearing this, it says it again.
    const known = originRef.current;
    if (known && window.parent !== window) {
      window.parent.postMessage(widgetMessage("ready"), known);
    }

    return () => window.removeEventListener("message", handle);
  }, []);

  const reportDrag = useCallback(
    (mode: DragMode, phase: DragPhase, dx: number, dy: number) =>
      post(widgetMessage("drag", { mode, phase, dx: Math.round(dx), dy: Math.round(dy) })),
    [post],
  );

  const reportLayout = useCallback(
    (layout: WidgetLayout) => post(widgetMessage("resize", { layout })),
    [post],
  );

  const reportOpen = useCallback(
    (isOpen: boolean) => post(widgetMessage(isOpen ? "opened" : "closed")),
    [post],
  );

  const reportError = useCallback(
    (message: string) => post(widgetMessage("error", { message })),
    [post],
  );

  const requestNavigate = useCallback(
    (path: string, section?: string) =>
      new Promise<{ ok: boolean; result: string }>((resolve) => {
        if (!originRef.current || window.parent === window) {
          resolve({ ok: false, result: "Pages cannot be opened here." });
          return;
        }
        const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
        const timer = setTimeout(() => {
          pendingNavigations.current.delete(id);
          resolve({ ok: false, result: "The page did not answer." });
        }, NAVIGATE_TIMEOUT_MS);
        pendingNavigations.current.set(id, (answer) => {
          clearTimeout(timer);
          resolve(answer);
        });
        post(widgetMessage("navigate", section ? { id, path, section } : { id, path }));
      }),
    [post],
  );

  return { parentOrigin, userId, hostViewport, reportLayout, reportDrag, reportOpen, reportError, requestNavigate };
}
