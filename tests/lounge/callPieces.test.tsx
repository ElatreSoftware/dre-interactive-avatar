import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSession, stubSessionEndpoint } from "../avatar/fakeSession";

vi.mock("@elatre/liveavatar-web-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof SdkModule>();
  return { ...actual, ElevenLabsAgentSession: FakeSession };
});

import type * as SdkModule from "@elatre/liveavatar-web-sdk";
import { AgentEventsEnum, SessionEvent } from "@elatre/liveavatar-web-sdk";
import { CallTimer, formatCallTime } from "@/components/lounge/CallTimer";
import { LiveCaptions } from "@/components/lounge/LiveCaptions";
import { PoorConnectionToast } from "@/components/lounge/PoorConnectionToast";
import { connect, renderInCall } from "./harness";

beforeEach(() => {
  FakeSession.last = null;
  stubSessionEndpoint();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("formatCallTime", () => {
  it.each([
    [0, "00:00"],
    [75, "01:15"],
    [3723, "1:02:03"],
    [-5, "00:00"],
  ])("%s s → %s", (seconds, text) => {
    expect(formatCallTime(seconds)).toBe(text);
  });
});

describe("CallTimer", () => {
  it("reads zero until Dr. E is on screen, then counts from when he appeared", async () => {
    const view = renderInCall(<CallTimer />);
    expect(screen.getByRole("timer")).toHaveTextContent("00:00");

    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    await connect(view);
    // The clock starts on its first tick, just after Dr. E appears.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(screen.getByRole("timer")).toHaveTextContent("00:00");
    clock.mockReturnValue(now + 3_200);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_050));
    });

    expect(screen.getByRole("timer")).toHaveTextContent("00:03");
    expect(screen.getByRole("timer")).toHaveAccessibleName("Call time 00:03");
  });
});

describe("PoorConnectionToast", () => {
  it("shows while the connection is bad, can be closed, and returns on the next bad spell", async () => {
    const view = renderInCall(<PoorConnectionToast />);
    const session = await connect(view);
    // Listening: the call is live.
    act(() => session.fire(AgentEventsEnum.USER_SPEAK_STARTED, { event_id: "e" }));

    act(() => session.fire(SessionEvent.SESSION_CONNECTION_QUALITY_CHANGED, "BAD"));
    expect(screen.getByRole("status")).toHaveTextContent("Poor connection");

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Poor connection")).not.toBeInTheDocument();

    act(() => session.fire(SessionEvent.SESSION_CONNECTION_QUALITY_CHANGED, "GOOD"));
    act(() => session.fire(SessionEvent.SESSION_CONNECTION_QUALITY_CHANGED, "BAD"));
    expect(screen.getByText("Poor connection")).toBeInTheDocument();
  });
});

describe("LiveCaptions", () => {
  it("shows nothing of Dr. E's answer until his voice starts", async () => {
    const view = renderInCall(<LiveCaptions mediaElement={null} />);
    const session = await connect(view);

    act(() =>
      session.fire(AgentEventsEnum.AVATAR_TRANSCRIPTION_CHUNK, { event_id: "e", text: "Hello there." }),
    );
    expect(screen.queryByTestId("avatar-captions")).not.toBeInTheDocument();

    act(() => session.fire(AgentEventsEnum.AVATAR_SPEAK_STARTED, { event_id: "u1" }));
    const captions = screen.getByTestId("avatar-captions");
    expect(captions).toHaveAttribute("data-speaker", "avatar");
    expect(captions).toHaveTextContent("Hello there.");
  });

  it("shows the visitor's own words as they are heard", async () => {
    const view = renderInCall(<LiveCaptions mediaElement={null} />);
    const session = await connect(view);

    act(() => session.fire(AgentEventsEnum.USER_TRANSCRIPTION, { event_id: "e", text: "Do my gums bleed?" }));
    const captions = screen.getByTestId("avatar-captions");
    expect(captions).toHaveAttribute("data-speaker", "user");
    expect(captions).toHaveTextContent("Do my gums bleed?");
  });
});
