// Ported unchanged in behaviour from dre-web-app VideoAvatarWidget/captionTimeline.ts.
/**
 * Keeps subtitles in step with the avatar's voice on long answers.
 *
 * There is no word timing from the vendor: only the text, and when the avatar
 * starts and stops talking. So the clock here runs on the audio itself:
 *
 *  - it advances only while the voice is actually sounding;
 *  - the voice pauses at punctuation, so each pause re-anchors the subtitles
 *    to the nearest comma or sentence end, which cancels drift as it goes
 *    instead of letting it build over a long answer;
 *  - the pace is measured from what the voice just did and used for what it
 *    says next.
 *
 * The constants come from recordings of this agent's own calls (five answers
 * of 350 to 740 characters): the voice sounds for 37 to 41 ms per character,
 * spends about a third of its time in pauses (55 to 60 ms per character
 * overall), and pauses for 260 ms or more at roughly two in three punctuation
 * marks. Its sentences are long, about 150 characters, so commas matter as
 * much as full stops.
 *
 * Checked again on 7 Dec 2026 against the audio of three recorded calls with
 * the agent as it is configured now (voice model eleven_v3_conversational,
 * expressive mode on, speed 1.0): whole answers sound for 39 to 45 ms per
 * character, about 42 in the middle, and take 51 to 60 ms per character with
 * their pauses, so pauses are nearer a quarter of the time than a third. The
 * two starting values below follow that. If the agent's voice speed is ever
 * changed, both scale by 1 / speed; the pace measured during a call corrects
 * the rest.
 */

export type VoiceSample = "voiced" | "silent" | "unknown";

export interface Timeline {
  /** The cue on screen. */
  index: number;
  /** Voiced milliseconds spent on this cue. */
  elapsedMs: number;
  /** Length of the current silence. */
  silenceMs: number;
}

export const INITIAL_TIMELINE: Timeline = { index: 0, elapsedMs: 0, silenceMs: 0 };

/** Voiced time per character, before anything has been measured on this visit. */
export const DEFAULT_MS_PER_CHAR = 42;
const MIN_MS_PER_CHAR = 28;
const MAX_MS_PER_CHAR = 80;
/** With no audio to listen to, pauses have to be allowed for in the pace itself. */
const UNHEARD_PACE_FACTOR = 1.35;

export interface Tuning {
  /** A silence this long is a pause at punctuation, not the gap between two words. */
  pauseMs: number;
  /** How far past its estimate a cue waits for the voice's pause before moving on anyway. */
  sentenceOverrun: number;
  clauseOverrun: number;
  /** A pause is matched to a punctuation mark only if it lands this close to it, as a share of the cue. */
  snapReach: number;
}

/**
 * Chosen by replaying this logic over the recorded answers against the true
 * time of every word (from forced alignment) and keeping what tracked best:
 * the right subtitle on screen about 91% of the time, 0.2 s off on average.
 */
export const DEFAULT_TUNING: Tuning = {
  pauseMs: 200,
  sentenceOverrun: 2,
  clauseOverrun: 1.15,
  snapReach: 0.6,
};

const MIN_CUE_MS = 450;

const SENTENCE_END = /[.!?…]["')\]]?$/;
const CLAUSE_END = /[,;:]["')\]]?$/;
const PUNCTUATION = /[.!?…,;:]["')\]]?(?=\s)/g;

export function endsSentence(cue: string): boolean {
  return SENTENCE_END.test(cue);
}

function endsClause(cue: string): boolean {
  return CLAUSE_END.test(cue);
}

export function cueVoicedMs(cue: string, msPerChar: number): number {
  return Math.max(MIN_CUE_MS, cue.length * msPerChar);
}

function overrun(cue: string, tuning: Tuning): number {
  if (endsSentence(cue)) return tuning.sentenceOverrun;
  if (endsClause(cue)) return tuning.clauseOverrun;
  return 1;
}

function endsAtPunctuation(cue: string): boolean {
  return endsSentence(cue) || endsClause(cue);
}

/**
 * Where in a cue the voice may pause, as fractions of the cue: its start (when
 * the cue before it ended at punctuation), each mark inside it, and its end.
 */
export function pausePoints(cues: string[], index: number): number[] {
  // Callers pass an index inside `cues`; the fallbacks only satisfy the type checker.
  const cue = cues[index] ?? "";
  const points: number[] = [];
  if (index === 0 || endsAtPunctuation(cues[index - 1] ?? "")) points.push(0);
  for (const match of cue.matchAll(PUNCTUATION)) {
    points.push((match.index + match[0].length) / cue.length);
  }
  if (endsAtPunctuation(cue)) points.push(1);
  return points;
}

/** Advances the timeline by one tick of `dtMs`. Pure, so every drift case is a unit test. */
export function stepTimeline(
  state: Timeline,
  cues: string[],
  dtMs: number,
  voice: VoiceSample,
  msPerChar: number,
  tuning: Tuning = DEFAULT_TUNING,
): Timeline {
  const lastIndex = cues.length - 1;
  if (lastIndex < 0) return state;
  let index = Math.min(state.index, lastIndex);
  let elapsedMs = state.elapsedMs;

  if (voice === "silent") {
    return { index, elapsedMs, silenceMs: state.silenceMs + dtMs };
  }

  const pace = voice === "unknown" ? msPerChar * UNHEARD_PACE_FACTOR : msPerChar;

  // The voice has come back after a real pause: it was at a punctuation mark.
  // Move the subtitle clock to the nearest one.
  if (voice === "voiced" && state.silenceMs >= tuning.pauseMs) {
    const duration = cueVoicedMs(cues[index] ?? "", pace);
    const position = elapsedMs / duration;
    let nearest: number | null = null;
    for (const point of pausePoints(cues, index)) {
      if (nearest === null || Math.abs(point - position) < Math.abs(nearest - position))
        nearest = point;
    }
    if (nearest !== null && Math.abs(nearest - position) <= tuning.snapReach) {
      if (nearest === 1 && index < lastIndex) {
        index += 1;
        elapsedMs = 0;
      } else {
        elapsedMs = nearest * duration;
      }
    }
  }

  elapsedMs += dtMs;

  // A cue that ends at punctuation waits for the voice's pause, so the next
  // one starts with the voice rather than ahead of it.
  while (index < lastIndex) {
    const cue = cues[index] ?? "";
    const duration = cueVoicedMs(cue, pace);
    const limit = voice === "voiced" ? duration * overrun(cue, tuning) : duration;
    if (elapsedMs < limit) break;
    elapsedMs -= limit;
    index += 1;
  }

  return { index, elapsedMs, silenceMs: 0 };
}

/**
 * Blends a measured pace into the current one. Short utterances are ignored:
 * a two-word reply says little about how fast the voice reads a paragraph.
 */
export function calibratePace(current: number, voicedMs: number, chars: number): number {
  if (chars < 40 || voicedMs < 1_500) return current;
  const measured = Math.min(MAX_MS_PER_CHAR, Math.max(MIN_MS_PER_CHAR, voicedMs / chars));
  return (current + measured) / 2;
}
