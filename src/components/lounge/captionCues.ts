// Ported unchanged in behaviour from dre-web-app VideoAvatarWidget/captionCues.ts.
/**
 * Movie-style subtitles: speech is cut into short cues, shown one at a time.
 * When each cue shows is decided by `captionTimeline`, which follows the voice.
 */

/** About two short lines. Longer than this and a cue stops reading at a glance. */
export const MAX_CUE_CHARS = 64;

const SENTENCE_END = /[.!?…]["')\]]?$/;
const CLAUSE_END = /[,;:]["')\]]?$/;

/**
 * Splits text into cues. A cue always ends at a sentence end when one falls
 * inside the limit, otherwise at the last clause break, otherwise at the limit.
 * Cues depend only on the words before them, so text that grows as it streams
 * in never reshuffles the cues already shown.
 */
export function splitCues(text: string, maxChars: number = MAX_CUE_CHARS): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const cues: string[] = [];
  let current: string[] = [];
  let length = 0;
  /** Index in `current` after the last clause break, where a long cue may be cut. */
  let clauseBreak = 0;

  const flush = (count: number) => {
    cues.push(current.slice(0, count).join(" "));
    current = current.slice(count);
    length = current.join(" ").length;
    clauseBreak = 0;
  };

  for (const word of words) {
    const added = length === 0 ? word.length : length + 1 + word.length;
    if (added > maxChars && current.length > 0) {
      flush(clauseBreak > 0 ? clauseBreak : current.length);
    }
    current.push(word);
    length = length === 0 ? word.length : length + 1 + word.length;

    if (SENTENCE_END.test(word)) flush(current.length);
    else if (CLAUSE_END.test(word)) clauseBreak = current.length;
  }
  if (current.length > 0) flush(current.length);
  return cues;
}
