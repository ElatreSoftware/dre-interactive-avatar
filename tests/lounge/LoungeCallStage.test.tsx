import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSession, stubSessionEndpoint } from "../avatar/fakeSession";

vi.mock("@elatre/liveavatar-web-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof SdkModule>();
  return { ...actual, ElevenLabsAgentSession: FakeSession };
});

import type * as SdkModule from "@elatre/liveavatar-web-sdk";
import { AgentEventsEnum } from "@elatre/liveavatar-web-sdk";
import { LoungeCallStage } from "@/components/lounge/LoungeCallStage";
import { connect, renderInCall } from "./harness";

/** Anything that would offer the clinic-only tools, or hand the call to a floating widget. */
const FORBIDDEN = /x-?ray|analy[sz]e|upload|attach|report|tasks|minimi[sz]e|full screen/i;

async function openStage(props: { closeAfterEndMs?: number } = {}) {
  const onClose = vi.fn();
  const view = renderInCall(<LoungeCallStage title="Dr. E" onClose={onClose} {...props} />);
  const session = await connect(view);
  // Listening: the call is live.
  act(() => session.fire(AgentEventsEnum.USER_SPEAK_STARTED, { event_id: "e" }));
  act(() => session.fire(AgentEventsEnum.USER_SPEAK_ENDED, { event_id: "e" }));
  return { view, session, onClose };
}

beforeEach(() => {
  FakeSession.last = null;
  stubSessionEndpoint();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("LoungeCallStage", () => {
  it("is a dialog named for Dr. E, with his video in it", async () => {
    await openStage();
    const stage = screen.getByRole("dialog", { name: "Dr. E" });
    expect(within(stage).getByTestId("avatar-video")).toBeInTheDocument();
  });

  it("shows how the call is going and how long it has run", async () => {
    await openStage();
    expect(screen.getByText("Listening")).toBeInTheDocument();
    expect(screen.getByRole("timer")).toBeInTheDocument();
  });

  it("offers mute, stop, captions, messages and end — and nothing clinic-only, and no minimise", async () => {
    const { view } = await openStage();
    for (const name of [
      "Mute microphone",
      "Stop the avatar talking",
      "Turn off captions",
      "Hide messages",
      "End conversation",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(view.container.textContent).not.toMatch(FORBIDDEN);
    for (const element of view.container.querySelectorAll("[aria-label]")) {
      expect(element.getAttribute("aria-label")).not.toMatch(FORBIDDEN);
    }
  });

  it("opens Messages beside Dr. E as soon as he appears, and closes it on request", async () => {
    await openStage();
    expect(screen.getByRole("region", { name: "Messages" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Hide messages" }));
    expect(screen.queryByRole("region", { name: "Messages" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show messages" }));
    expect(screen.getByRole("region", { name: "Messages" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Close messages" }));
    expect(screen.queryByRole("region", { name: "Messages" })).not.toBeInTheDocument();
  });

  it("turns captions off and on", async () => {
    await openStage();
    await userEvent.click(screen.getByRole("button", { name: "Turn off captions" }));
    expect(screen.getByRole("button", { name: "Turn on captions" })).toHaveAttribute("aria-pressed", "false");
  });

  it("mutes the microphone", async () => {
    const { session } = await openStage();
    await userEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
    await waitFor(() => expect(session.calls.mute).toBe(1));
    expect(screen.getByRole("button", { name: "Unmute microphone" })).toBeInTheDocument();
  });

  it("asks before ending, with the safe answer focused", async () => {
    const { onClose } = await openStage();
    await userEvent.click(screen.getByRole("button", { name: "End conversation" }));

    const confirm = screen.getByRole("dialog", { name: "End this call?" });
    expect(within(confirm).getByRole("button", { name: "Keep talking" })).toHaveFocus();

    await userEvent.click(within(confirm).getByRole("button", { name: "Keep talking" }));
    expect(screen.queryByRole("dialog", { name: "End this call?" })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks on Escape, and a second Escape takes the question back", async () => {
    await openStage();
    screen.getByRole("dialog", { name: "Dr. E" }).focus();

    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "End this call?" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "End this call?" })).not.toBeInTheDocument();
  });

  it("closes when the call is ended", async () => {
    const { onClose } = await openStage();
    await userEvent.click(screen.getByRole("button", { name: "End conversation" }));
    await userEvent.click(screen.getByRole("button", { name: "End call" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("when Dr. E ends the call cleanly: offers to talk again, then closes by itself", async () => {
    const { session, onClose } = await openStage({ closeAfterEndMs: 400 });
    act(() => session.fire(AgentEventsEnum.SESSION_STOPPED, { event_id: "s", stop_reason: "USER_CLOSED" }));

    expect(await screen.findByRole("button", { name: "Talk again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End conversation" })).not.toBeInTheDocument();
    // The thread is put away with the call.
    expect(screen.queryByRole("region", { name: "Messages" })).not.toBeInTheDocument();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("starts a new call from the end screen", async () => {
    const { session } = await openStage({ closeAfterEndMs: 60_000 });
    act(() => session.fire(AgentEventsEnum.SESSION_STOPPED, { event_id: "s", stop_reason: "USER_CLOSED" }));

    await userEvent.click(await screen.findByRole("button", { name: "Talk again" }));
    await waitFor(() => expect(FakeSession.last).not.toBe(session));
    expect(FakeSession.last?.calls.start).toBe(1);
  });

  it("keeps an error on screen with a way to retry", async () => {
    const { session, onClose } = await openStage({ closeAfterEndMs: 50 });
    act(() => session.fire(AgentEventsEnum.SESSION_STOPPED, { event_id: "s", stop_reason: "IDLE_TIMEOUT" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/timed out/i);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    // Errors stay until the visitor closes them.
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("starts a new call from an error, after the server ended the last one", async () => {
    const { session } = await openStage();
    act(() => session.fire(AgentEventsEnum.SESSION_STOPPED, { event_id: "s", stop_reason: "IDLE_TIMEOUT" }));

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(FakeSession.last).not.toBe(session));
    expect(FakeSession.last?.calls.start).toBe(1);
  });

  it("offers no retry when trying again cannot help", async () => {
    const { session } = await openStage();
    act(() => session.fire(AgentEventsEnum.SESSION_STOPPED, { event_id: "s", stop_reason: "NO_CREDITS" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});
