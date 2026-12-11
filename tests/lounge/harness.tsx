import { act, render, waitFor, type RenderResult } from "@testing-library/react";
import type { ReactNode } from "react";
import { SessionEvent } from "@elatre/liveavatar-web-sdk";
import { AvatarProvider, useSession } from "@/avatar";
import { FakeSession } from "../avatar/fakeSession";

/**
 * Renders lounge pieces inside a real `AvatarProvider` (with the SDK swapped
 * for `FakeSession` by the calling test's `vi.mock`), plus a hidden button
 * that starts the session the way the landing does.
 */
function Starter() {
  const { startSession } = useSession();
  return (
    <button type="button" hidden data-testid="start" onClick={() => void startSession()}>
      start
    </button>
  );
}

export function renderInCall(ui: ReactNode): RenderResult {
  return render(
    <AvatarProvider config={{ avatarId: "avatar-1" }}>
      <Starter />
      {ui}
    </AvatarProvider>,
  );
}

/** Starts the session and brings the stream up. Returns the fake session to fire events on. */
export async function connect(view: RenderResult): Promise<FakeSession> {
  act(() => (view.getByTestId("start") as HTMLButtonElement).click());
  await waitFor(() => expect(FakeSession.last?.calls.start).toBe(1));
  const session = FakeSession.last!;
  act(() => session.fire(SessionEvent.SESSION_STREAM_READY));
  return session;
}
