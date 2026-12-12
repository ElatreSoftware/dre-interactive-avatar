import type { CSSProperties } from "react";
import type { AvatarIntroContent } from "@/components/avatar";

/** The same looping film of Dr. E as the Lounge (components/lounge). */
const DR_E_LOOP = "https://d3goxngvhjobay.cloudfront.net/common/IMG_2675.mp4";
export const DR_E_POSTER = "/images/dr-e-portrait.png";

const EN: AvatarIntroContent & { title: string } = {
  title: "Ask Dr. E",
  video: DR_E_LOOP,
  heading: "What do you need to do?",
  questionsLabel: "Try a question",
  questions: [
    "How do I send a treatment contract?",
    "Where are the printable first-visit questionnaires?",
    "Where can I find a supplier’s phone number?",
  ],
  placeholder: "Ask Dr. E anything…",
  sendLabel: "Send and start the call",
  closeLabel: "Close",
};

const FR: AvatarIntroContent & { title: string } = {
  title: "Demandez au Dr E",
  video: DR_E_LOOP,
  heading: "Que souhaitez-vous faire ?",
  questionsLabel: "Essayez une question",
  questions: [
    "Comment envoyer un contrat de traitement ?",
    "Où trouver les questionnaires de première visite à imprimer ?",
    "Où trouver le numéro d’un fournisseur ?",
  ],
  placeholder: "Posez votre question au Dr E…",
  sendLabel: "Envoyer et démarrer l’appel",
  closeLabel: "Fermer",
};

/** On the library's Investors Corner (/v2/investors/…), questions about its figures instead. */
const INVESTOR_QUESTIONS = {
  en: [
    "What does one existing clinic add in its first year?",
    "How do the four clinic networks compare in Year 3?",
    "What is Geneva’s revenue outlook for 2026?",
  ],
  fr: [
    "Que rapporte une clinique existante la première année ?",
    "Comment se comparent les quatre réseaux de cliniques en Année 3 ?",
    "Quelles sont les perspectives de chiffre d’affaires de Genève pour 2026 ?",
  ],
};
const isInvestorsPage = (path: string | undefined) => /^\/v2\/investors(\/|$)/.test(path ?? "");

/** The screen before an Ask Dr. E call, for a key whose variables say surface=ask_dr_e; none for any other key. */
export function askDrEIntro(variables: Record<string, string> | undefined) {
  if (variables?.surface !== "ask_dr_e") return null;
  const lang = variables.lang === "fr" ? "fr" : "en";
  const base = lang === "fr" ? FR : EN;
  return isInvestorsPage(variables.page_path) ? { ...base, questions: INVESTOR_QUESTIONS[lang] } : base;
}

/** The SDB Library's night blues in place of the widget's indigo (its Tailwind colours are CSS variables). */
export const SDB_THEME = {
  "--color-brand-950": "#16152d",
  "--color-brand-900": "#1f1e37",
  "--color-brand-800": "#201e32",
  "--color-brand-700": "#16152d",
  "--color-brand-600": "#1f1e37",
  "--color-brand-500": "#3d3b5c",
  "--color-brand-400": "#585967",
  // The Lounge's call controls (LoungeCall.module.css) in the library's navy, as the Lounge's "sdb" theme sets them.
  "--call-accent": "#1f1e37",
  "--call-accent-strong": "#16152d",
  "--call-navy": "#16152d",
  "--call-navy-rgb": "22, 21, 45",
  // The library's type: its system sans for text, Crimson for headings (AvatarIntro reads --font-heading).
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
  "--font-heading": '"SDB Crimson", Georgia, serif',
  "--caption-font": '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
} as CSSProperties;
