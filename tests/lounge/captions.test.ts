import { describe, expect, it } from "vitest";
import { MAX_CUE_CHARS, splitCues } from "@/components/lounge/captionCues";
import {
  DEFAULT_MS_PER_CHAR,
  INITIAL_TIMELINE,
  calibratePace,
  cueVoicedMs,
  pausePoints,
  stepTimeline,
  type Timeline,
  type VoiceSample,
} from "@/components/lounge/captionTimeline";

describe("splitCues", () => {
  it("ends a cue at each sentence end", () => {
    expect(splitCues("Hello there. How are you today?")).toEqual(["Hello there.", "How are you today?"]);
  });

  it("never makes a cue longer than the limit", () => {
    const text = "word ".repeat(80).trim();
    for (const cue of splitCues(text)) expect(cue.length).toBeLessThanOrEqual(MAX_CUE_CHARS);
  });

  it("cuts a long sentence at its last clause break when there is one", () => {
    const cues = splitCues(
      "When you brush twice a day, floss once, and see the hygienist regularly your gums usually settle",
    );
    expect(cues[0]?.endsWith(",")).toBe(true);
  });

  it("keeps the cues already shown as more text streams in", () => {
    const full = "Bleeding gums are common. They are often an early sign of gum disease, which is treatable.";
    const early = splitCues(full.slice(0, 40));
    const later = splitCues(full);
    // Every finished cue of the shorter text is still there, unchanged.
    expect(later.slice(0, early.length - 1)).toEqual(early.slice(0, -1));
  });

  it("returns nothing for empty text", () => {
    expect(splitCues("   ")).toEqual([]);
  });
});

/** Runs the timeline for `ms`, a 50 ms tick at a time, hearing `voice` throughout. */
function run(state: Timeline, cues: string[], ms: number, voice: VoiceSample): Timeline {
  let next = state;
  for (let t = 0; t < ms; t += 50) next = stepTimeline(next, cues, 50, voice, DEFAULT_MS_PER_CHAR);
  return next;
}

describe("stepTimeline", () => {
  const cues = ["Short one.", "Then a second, longer phrase follows here."];

  it("stays on a cue while it is still being said", () => {
    expect(run(INITIAL_TIMELINE, cues, 100, "voiced").index).toBe(0);
  });

  it("moves on once the cue has been voiced, plus its allowance at a sentence end", () => {
    const enough = cueVoicedMs(cues[0] ?? "", DEFAULT_MS_PER_CHAR) * 2 + 100;
    expect(run(INITIAL_TIMELINE, cues, enough, "voiced").index).toBe(1);
  });

  it("does not advance through silence", () => {
    const state = run(INITIAL_TIMELINE, cues, 3_000, "silent");
    expect(state.index).toBe(0);
    expect(state.silenceMs).toBe(3_000);
  });

  it("snaps to the next cue when the voice returns after a pause at a sentence end", () => {
    // Most of the first cue said, then a real pause, then the voice again.
    let state = run(INITIAL_TIMELINE, cues, 400, "voiced");
    state = run(state, cues, 300, "silent");
    state = stepTimeline(state, cues, 50, "voiced", DEFAULT_MS_PER_CHAR);
    expect(state.index).toBe(1);
  });

  it("never runs past the last cue", () => {
    expect(run(INITIAL_TIMELINE, cues, 60_000, "voiced").index).toBe(cues.length - 1);
  });

  it("leaves the state alone when there are no cues", () => {
    expect(stepTimeline(INITIAL_TIMELINE, [], 50, "voiced", DEFAULT_MS_PER_CHAR)).toBe(INITIAL_TIMELINE);
  });
});

describe("pausePoints", () => {
  it("marks the start after punctuation, each mark inside, and a punctuated end", () => {
    const cues = ["First.", "Well, then go."];
    expect(pausePoints(cues, 1)).toEqual([0, "Well,".length / "Well, then go.".length, 1]);
  });
});

describe("calibratePace", () => {
  it("ignores answers too short to say anything about the pace", () => {
    expect(calibratePace(42, 800, 20)).toBe(42);
  });

  it("blends a measured pace into the current one, within bounds", () => {
    expect(calibratePace(42, 5_000, 100)).toBe(46);
    expect(calibratePace(42, 100_000, 100)).toBe((42 + 80) / 2);
  });
});
