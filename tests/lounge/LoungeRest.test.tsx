import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requestMicrophoneAccess = vi.fn();
vi.mock("@/avatar/microphone", () => ({
  requestMicrophoneAccess: () => requestMicrophoneAccess(),
}));

import { LoungeRest, type LoungeRestProps } from "@/components/lounge/LoungeRest";
import { SNIPPETS } from "@/components/lounge/snippets";

/** Anything that would offer the clinic-only tools the lounge must never show. */
const FORBIDDEN = /x-?ray|analy[sz]e|upload|attach|report|tasks/i;

function renderRest(props: Partial<LoungeRestProps> = {}) {
  const onStart = vi.fn().mockResolvedValue(undefined);
  const onPermission = vi.fn();
  const view = render(
    <LoungeRest onStart={onStart} onPermission={onPermission} error={null} hasTalked={false} {...props} />,
  );
  return { ...view, onStart: props.onStart ?? onStart, onPermission: props.onPermission ?? onPermission };
}

beforeEach(() => {
  requestMicrophoneAccess.mockReset();
});

describe("LoungeRest", () => {
  it("names Dr. E in one accessible heading, though it is drawn a word at a time", () => {
    renderRest();
    expect(screen.getByRole("heading", { level: 1, name: "Talk to Dr. E" })).toBeInTheDocument();
  });

  it("runs the examples twice for a seamless loop, with the copy hidden from assistive tech", () => {
    const { container } = renderRest();
    const lists = container.querySelectorAll("ul");
    expect(lists).toHaveLength(2);
    expect(lists[0]).not.toHaveAttribute("aria-hidden");
    expect(lists[1]).toHaveAttribute("aria-hidden", "true");
    // Only the first copy is in the accessibility tree.
    expect(screen.getAllByRole("listitem")).toHaveLength(SNIPPETS.length);
  });

  it("shows Dr. E moving, silent, with the still portrait until the video loads", () => {
    renderRest();
    const video = screen.getByLabelText("Dr. E") as HTMLVideoElement;
    expect(video.tagName).toBe("VIDEO");
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute("poster", "/images/dr-e-portrait.png");
  });

  it("offers no clinic-only tools anywhere", () => {
    const { container } = renderRest();
    expect(container.textContent).not.toMatch(FORBIDDEN);
    for (const element of container.querySelectorAll("[aria-label]")) {
      expect(element.getAttribute("aria-label")).not.toMatch(FORBIDDEN);
    }
    for (const snippet of SNIPPETS) {
      expect(Object.values(snippet).join(" ")).not.toMatch(FORBIDDEN);
    }
  });

  it("asks for the microphone first, then starts the call", async () => {
    requestMicrophoneAccess.mockResolvedValue("granted");
    const { onStart, onPermission } = renderRest();

    await userEvent.click(screen.getByRole("button", { name: /start talking/i }));

    await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
    expect(onPermission).toHaveBeenCalledWith("granted");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("holds the button while the microphone is being asked for", async () => {
    let grant!: (value: string) => void;
    requestMicrophoneAccess.mockReturnValue(new Promise((resolve) => (grant = resolve)));
    renderRest();

    const button = screen.getByRole("button", { name: /start talking/i });
    await userEvent.click(button);
    expect(button).toBeDisabled();

    grant("granted");
    await waitFor(() => expect(button).toBeEnabled());
  });

  it.each([
    ["denied", /microphone access is blocked/i],
    ["unavailable", /couldn't find a microphone/i],
    ["blocked_by_embedder", /hasn't allowed microphone access/i],
  ])("explains %s and does not start the call", async (permission, message) => {
    requestMicrophoneAccess.mockResolvedValue(permission);
    const { onStart, onPermission } = renderRest();

    await userEvent.click(screen.getByRole("button", { name: /start talking/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(onStart).not.toHaveBeenCalled();
    expect(onPermission).toHaveBeenCalledWith(permission);
  });

  it("clears an old notice when trying again", async () => {
    requestMicrophoneAccess.mockResolvedValueOnce("denied").mockResolvedValueOnce("granted");
    renderRest();
    const button = screen.getByRole("button", { name: /start talking/i });

    await userEvent.click(button);
    await screen.findByRole("alert");
    await userEvent.click(button);

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("shows a session error, and offers to talk again", () => {
    renderRest({ error: "Dr. E is unavailable right now.", hasTalked: true });
    expect(screen.getByRole("alert")).toHaveTextContent("Dr. E is unavailable right now.");
    expect(screen.getByRole("button", { name: /talk again/i })).toBeInTheDocument();
  });

  it("tells the visitor the microphone will be asked for when nothing is wrong", () => {
    renderRest();
    const side = screen.getByRole("button", { name: /start talking/i }).closest("div")!.parentElement!;
    expect(within(side).getByText(/will ask for your microphone/i)).toBeInTheDocument();
  });
});
