// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { holdCallLine, isCallLiveElsewhere } from "@/avatar/oneCall";

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

describe("oneCall", () => {
  it("is free when no tab has a call", () => {
    expect(isCallLiveElsewhere()).toBe(false);
  });

  it("does not block the tab that holds the line", () => {
    const release = holdCallLine();
    expect(isCallLiveElsewhere()).toBe(false);
    release();
  });

  it("sees another tab's live call, and frees the line when it goes quiet", () => {
    const now = Date.now();
    localStorage.setItem("dre-live-call", JSON.stringify({ id: "other-tab", at: now }));
    expect(isCallLiveElsewhere(now + 1_000)).toBe(true);
    expect(isCallLiveElsewhere(now + 60_000)).toBe(false);
  });

  it("clears its own line when the call ends", () => {
    const release = holdCallLine();
    expect(localStorage.getItem("dre-live-call")).not.toBeNull();
    release();
    expect(localStorage.getItem("dre-live-call")).toBeNull();
  });
});
