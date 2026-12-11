import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSession, stubMicrophone, stubSessionEndpoint } from "../avatar/fakeSession";

vi.mock("@elatre/liveavatar-web-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof SdkModule>();
  return { ...actual, ElevenLabsAgentSession: FakeSession };
});

import type * as SdkModule from "@elatre/liveavatar-web-sdk";
import { AgentEventsEnum, SessionEvent } from "@elatre/liveavatar-web-sdk";
import { LoungeApp } from "@/app/lounge/[embedKey]/LoungeApp";

function renderLounge() {
  return render(
    <LoungeApp embedKey="pk_test" grant="g" avatarId="avatar-1" parentOrigin="https://acme.example" name="Acme" />,
  );
}

async function startTalking() {
  await userEvent.click(screen.getByRole("button", { name: /start talking|talk again/i }));
  await waitFor(() => expect(FakeSession.last?.calls.start).toBe(1));
  const session = FakeSession.last!;
  act(() => session.fire(SessionEvent.SESSION_STREAM_READY));
  return session;
}

beforeEach(() => {
  FakeSession.last = null;
  stubSessionEndpoint();
  stubMicrophone("granted");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("LoungeApp", () => {
  it("tells the framing page, and only it, when the call screen opens and closes", async () => {
    const parent = { postMessage: vi.fn() };
    const spy = vi.spyOn(window, "parent", "get").mockReturnValue(parent as unknown as Window);
    try {
      renderLounge();
      expect(parent.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ source: "dre-widget", type: "closed" }), "https://acme.example");

      await startTalking();
      expect(parent.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ source: "dre-widget", type: "opened" }), "https://acme.example");

      await userEvent.click(screen.getByRole("button", { name: "End conversation" }));
      await userEvent.click(screen.getByRole("button", { name: "End call" }));
      await waitFor(() =>
        expect(parent.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "closed" }), "https://acme.example"),
      );
    } finally {
      spy.mockRestore();
    }
  });

  it("goes from the landing to the call, and back with Talk again", async () => {
    renderLounge();
    expect(screen.getByRole("heading", { name: "Talk to Dr. E" })).toBeInTheDocument();

    await startTalking();
    expect(screen.getByRole("dialog", { name: "Dr. E" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "End conversation" }));
    await userEvent.click(screen.getByRole("button", { name: "End call" }));

    expect(await screen.findByRole("button", { name: /talk again/i })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Dr. E" })).not.toBeInTheDocument();
  });

  it("can start again from the landing after the server ended the call", async () => {
    renderLounge();
    const first = await startTalking();
    act(() => first.fire(AgentEventsEnum.SESSION_STOPPED, { event_id: "s", stop_reason: "IDLE_TIMEOUT" }));
    await userEvent.click(await screen.findByRole("button", { name: "Close" }));

    const second = await (async () => {
      await userEvent.click(await screen.findByRole("button", { name: /talk again/i }));
      await waitFor(() => expect(FakeSession.last).not.toBe(first));
      return FakeSession.last!;
    })();
    expect(second.calls.start).toBe(1);
  });
});
