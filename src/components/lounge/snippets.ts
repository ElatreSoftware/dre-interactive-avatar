/**
 * What the lounge's example cards say.
 *
 * The web app's cards are clinic-staff actions — booking, notes, recalls, an
 * X-ray reading. The lounge is for visitors, and its Dr. E has no clinic
 * tools: these are questions he can answer from what he knows, so nothing here
 * promises an action he cannot take. These are the patients' cards; the SDB
 * Library's Lounge has clinicians' cards in EN and FR (copy.tsx).
 */

export type SnippetIcon = "calendar" | "chat" | "person" | "care" | "recall";
export type SnippetTone = "blue" | "teal" | "violet" | "amber" | "rose";

export interface Snippet {
  /** What the visitor asks. */
  said: string;
  icon: SnippetIcon;
  tone: SnippetTone;
  /** What kind of answer it was. */
  tag: string;
  meta: string;
  /** The gist of the answer. */
  result: string;
}

export const SNIPPETS: readonly Snippet[] = [
  {
    said: "What happens at a hygiene appointment?",
    icon: "calendar",
    tone: "blue",
    tag: "Walked through",
    meta: "Hygiene visit",
    result: "Scale, polish and advice · 30–45 min",
  },
  {
    said: "Is it normal for my gums to bleed when I brush?",
    icon: "person",
    tone: "teal",
    tag: "Explained",
    meta: "Gum health",
    result: "A common early sign · what helps",
  },
  {
    said: "I chipped a tooth. Should I worry?",
    icon: "chat",
    tone: "violet",
    tag: "Advice given",
    meta: "Chipped tooth",
    result: "When it's urgent · what to do now",
  },
  {
    said: "How do I look after a new filling?",
    icon: "care",
    tone: "amber",
    tag: "Aftercare",
    meta: "Fillings",
    result: "The first 24 hours · what to avoid",
  },
  {
    said: "How often should I have a check-up?",
    icon: "recall",
    tone: "rose",
    tag: "Explained",
    meta: "Check-ups",
    result: "Usually every 6 to 12 months",
  },
  {
    said: "What helps with sensitive teeth?",
    icon: "chat",
    tone: "blue",
    tag: "Advice given",
    meta: "Sensitivity",
    result: "Desensitising paste · when to see a dentist",
  },
];
