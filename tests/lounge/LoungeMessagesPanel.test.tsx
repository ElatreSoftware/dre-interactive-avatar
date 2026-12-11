import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSession, stubSessionEndpoint } from "../avatar/fakeSession";

vi.mock("@elatre/liveavatar-web-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof SdkModule>();
  return { ...actual, ElevenLabsAgentSession: FakeSession };
});

import type * as SdkModule from "@elatre/liveavatar-web-sdk";
import { AgentEventsEnum } from "@elatre/liveavatar-web-sdk";
import { LoungeMessagesPanel } from "@/components/lounge/LoungeMessagesPanel";
import { connect, renderInCall } from "./harness";

const FORBIDDEN = /x-?ray|analy[sz]e|upload|attach|report|tasks|mention a patient/i;

async function openPanel() {
  const view = renderInCall(<LoungeMessagesPanel speakerName="Dr. E" />);
  const session = await connect(view);
  // Listening: the call is live, so the box is open for typing.
  act(() => session.fire(AgentEventsEnum.USER_SPEAK_STARTED, { event_id: "e" }));
  return { view, session };
}

beforeEach(() => {
  FakeSession.last = null;
  stubSessionEndpoint();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("LoungeMessagesPanel", () => {
  it("invites the visitor to speak or type before anything is said", () => {
    renderInCall(<LoungeMessagesPanel speakerName="Dr. E" />);
    expect(screen.getByText(/nothing said yet/i)).toBeInTheDocument();
  });

  it("keeps the box closed until the call is live", () => {
    renderInCall(<LoungeMessagesPanel speakerName="Dr. E" />);
    const box = screen.getByLabelText(/type a message/i);
    expect(box).toBeDisabled();
    expect(box).toHaveAttribute("placeholder", expect.stringMatching(/once the call connects/i));
  });

  it("shows both sides of the conversation, each named for screen readers", async () => {
    const { session } = await openPanel();
    act(() => {
      session.fire(AgentEventsEnum.USER_TRANSCRIPTION, { event_id: "u", text: "Do my gums bleed?" });
      session.fire(AgentEventsEnum.AVATAR_SPEAK_STARTED, { event_id: "a" });
      session.fire(AgentEventsEnum.AVATAR_TRANSCRIPTION_CHUNK, { event_id: "a1", text: "Sometimes they do." });
    });

    const list = screen.getByRole("list", { name: "Conversation" });
    const [first, second] = within(list).getAllByRole("listitem");
    expect(first).toHaveAttribute("data-role", "user");
    expect(first).toHaveTextContent("You said: Do my gums bleed?");
    expect(second).toHaveAttribute("data-role", "avatar");
    expect(second).toHaveTextContent("Dr. E said: Sometimes they do.");
  });

  it("marks a turn Dr. E was cut off in", async () => {
    const { session } = await openPanel();
    act(() => {
      session.fire(AgentEventsEnum.AVATAR_SPEAK_STARTED, { event_id: "a" });
      session.fire(AgentEventsEnum.AVATAR_TRANSCRIPTION_CHUNK, { event_id: "a1", text: "Once upon a" });
      session.fire(AgentEventsEnum.ELEVENLABS_AGENT_EVENT, {
        event_id: "i",
        elevenlabs_event_type: "interruption",
        data: {},
      });
    });
    expect(screen.getByText("Interrupted")).toBeInTheDocument();
  });

  it("sends typed text on Enter, shows it, and clears the box", async () => {
    const { session } = await openPanel();
    const box = screen.getByLabelText(/type a message/i);

    await userEvent.type(box, "What helps sensitive teeth?{Enter}");

    expect(session.calls.userMessages).toEqual(["What helps sensitive teeth?"]);
    expect(box).toHaveValue("");
    expect(screen.getByRole("list", { name: "Conversation" })).toHaveTextContent("What helps sensitive teeth?");
  });

  it("starts a new line on Shift+Enter instead of sending", async () => {
    const { session } = await openPanel();
    const box = screen.getByLabelText(/type a message/i);

    await userEvent.type(box, "line one{Shift>}{Enter}{/Shift}line two");

    expect(session.calls.userMessages).toEqual([]);
    expect(box).toHaveValue("line one\nline two");
  });

  it("will not send an empty message", async () => {
    const { session } = await openPanel();
    const send = screen.getByRole("button", { name: /send message/i });
    expect(send).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/type a message/i), "   {Enter}");
    expect(session.calls.userMessages).toEqual([]);
  });

  it("tells Dr. E the visitor is typing, so he holds off talking over them", async () => {
    const { session } = await openPanel();
    await userEvent.type(screen.getByLabelText(/type a message/i), "hi");
    expect(session.calls.userActivity).toBeGreaterThan(0);
  });

  it("has no attach button and no clinic-only wording", async () => {
    const { view } = await openPanel();
    // Send is the only button (the harness start button is hidden, so role queries skip it).
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Send message"]);
    expect(view.container.textContent).not.toMatch(FORBIDDEN);
    for (const element of view.container.querySelectorAll("[aria-label], [placeholder]")) {
      expect(element.getAttribute("aria-label") ?? "").not.toMatch(FORBIDDEN);
      expect(element.getAttribute("placeholder") ?? "").not.toMatch(FORBIDDEN);
    }
  });
});
