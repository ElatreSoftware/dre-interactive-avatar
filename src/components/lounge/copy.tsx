"use client";

import { createContext, useContext, type ReactNode } from "react";
import { SNIPPETS, type Snippet } from "./snippets";

/**
 * Every word the lounge shows, for one audience and language.
 *
 * Two audiences. Patients (the default, every customer's key) ask about their
 * teeth or their visit, in English. Clinicians, the SDB Library's Lounge (a
 * key whose variables say `surface=lounge`), talk through clinical questions
 * with Dr. E, in English or French, in the library's own look (`theme: "sdb"`).
 * The clinician wording offers clinical questions only: nothing about X-rays,
 * reports, PDFs, appointments or patients.
 */
export interface LoungeCopy {
  lang: "en" | "fr";
  /** The SDB Library's colours and type, instead of the DRE look. */
  theme?: "sdb";
  /** "Powered by Dr. E Solutions" under the portrait, linking to Dr. E Solutions. */
  credit?: { label: string; name: string; href: string };
  /** The heading, a word at a time; `isName` words are the name, in the accent colour. */
  heading: { word: string; isName: boolean }[];
  lede: string;
  snippetsLabel: string;
  snippets: readonly Snippet[];
  start: string;
  again: string;
  tryAgain: string;
  close: string;
  hint: string;
  permission: { denied: string; unavailable: string; blocked_by_embedder: string };
  /** Another tab of the site already has a call with Dr. E going (avatar/oneCall). */
  busy: string;
  stage: { connecting: string; ended: string; failed: string; ready: string; live: string };
  status: { idle: string; connecting: string; listening: string; speaking: string; ended: string; error: string; userTalking: string };
  controls: {
    mute: string; unmute: string; interrupt: string; captionsOn: string; captionsOff: string;
    showMessages: string; hideMessages: string; end: string; confirm: string; keepTalking: string; endCall: string;
  };
  messages: {
    title: string; close: string; empty: string; conversation: string; typeLabel: string;
    placeholder: (name: string) => string; waiting: string; enterHint: string; send: string;
    youSaid: string; saidBy: (name: string) => string; interrupted: string;
  };
  poorConnection: string;
  callTime: (time: string) => string;
}

const patient: LoungeCopy = {
  lang: "en",
  heading: [
    { word: "Talk", isName: false },
    { word: "to", isName: false },
    { word: "Dr.", isName: true },
    { word: "E", isName: true },
  ],
  lede: "Ask anything about your teeth or your visit, by voice or text.",
  snippetsLabel: "You ask, Dr. E answers",
  snippets: SNIPPETS,
  start: "Start talking",
  again: "Talk again",
  tryAgain: "Try again",
  close: "Close",
  hint: "Dr. E will ask for your microphone.",
  permission: {
    denied: "Microphone access is blocked. Allow it in your browser, then try again.",
    unavailable: "We couldn't find a microphone. Plug one in and try again.",
    blocked_by_embedder: "This page hasn't allowed microphone access.",
  },
  busy: "You're already in a call with Dr. E in another tab. Carry on there, or end that call first.",
  stage: { connecting: "Connecting you now…", ended: "Call ended", failed: "Couldn't connect", ready: "Ready when you are", live: "Dr. E, live" },
  status: {
    idle: "Ready", connecting: "Connecting", listening: "Listening", speaking: "Speaking",
    ended: "Call ended", error: "Problem", userTalking: "Listening to you",
  },
  controls: {
    mute: "Mute microphone", unmute: "Unmute microphone", interrupt: "Stop the avatar talking",
    captionsOn: "Turn on captions", captionsOff: "Turn off captions", showMessages: "Show messages",
    hideMessages: "Hide messages", end: "End conversation", confirm: "End this call?", keepTalking: "Keep talking", endCall: "End call",
  },
  messages: {
    title: "Messages", close: "Close messages", empty: "Nothing said yet. Speak, or type a message below.",
    conversation: "Conversation", typeLabel: "Type a message", placeholder: (name) => `Message ${name}…`,
    waiting: "Available once the call connects", enterHint: "Enter to send · Shift+Enter for a new line",
    send: "Send message", youSaid: "You said: ", saidBy: (name) => `${name} said: `, interrupted: "Interrupted",
  },
  poorConnection: "Poor connection",
  callTime: (time) => `Call time ${time}`,
};

/** Where "Powered by Dr. E Solutions" leads. */
const SOLUTIONS_URL = process.env.NEXT_PUBLIC_DR_E_SOLUTIONS_URL || "https://qa-solutions.dr-e.com";

const clinicianEn: LoungeCopy = {
  ...patient,
  theme: "sdb",
  credit: { label: "Powered by", name: "Dr. E Solutions", href: SOLUTIONS_URL },
  lede: "Bring a clinical question or an SDB protocol. Talk through a case, weigh the diagnoses, plan treatment or check how the clinic does it, with Dr. E, by voice or text.",
  snippetsLabel: "Clinical and SDB Library questions",
  snippets: [
    { said: "Localised recession on 21. What should I check first?", icon: "person", tone: "blue", tag: "Case review", meta: "Periodontics", result: "History, probing, mucogingival · next steps" },
    { said: "How do we set up the room for implant surgery?", icon: "calendar", tone: "teal", tag: "SDB Library", meta: "Implant Studio", result: "Set-up and instruments · who does what" },
    { said: "When would you stage treatment over one visit?", icon: "calendar", tone: "teal", tag: "Planning", meta: "Sequencing", result: "Stability first · what decides the order" },
    { said: "Pulpitis or cracked tooth: how do I tell them apart?", icon: "chat", tone: "violet", tag: "Diagnosis", meta: "Differential", result: "Tests that separate them · red flags" },
    { said: "What is our sterilisation cycle for handpieces?", icon: "care", tone: "violet", tag: "SDB Library", meta: "Clinical safety", result: "Steps in order · the checks to log" },
    { said: "Deep caries near the pulp: indirect capping or endodontics?", icon: "care", tone: "amber", tag: "Diagnosis", meta: "Endodontics", result: "Signs that decide · what to test first" },
    { said: "Basic, advanced or holistic plan for a worn dentition?", icon: "recall", tone: "rose", tag: "Options", meta: "Treatment plans", result: "Three levels · trade-offs of each" },
    { said: "What does the ortho team check at a ClinCheck review?", icon: "person", tone: "amber", tag: "SDB Library", meta: "Ortho Design Boutique", result: "The review steps · who signs off" },
    { said: "Which factors raise the risk of implant failure?", icon: "chat", tone: "blue", tag: "Planning", meta: "Implants", result: "Systemic, local, occlusal · how to weigh them" },
  ],
  hint: "Dr. E will ask for your microphone. Every clinical decision stays yours to confirm.",
};

const clinicianFr: LoungeCopy = {
  lang: "fr",
  theme: "sdb",
  credit: { label: "Propulsé par", name: "Dr. E Solutions", href: SOLUTIONS_URL },
  heading: [
    { word: "Échanger", isName: false },
    { word: "avec", isName: false },
    { word: "le", isName: false },
    { word: "Dr", isName: true },
    { word: "E", isName: true },
  ],
  lede: "Une question clinique ou un protocole SDB ? Passez un cas en revue, comparez les hypothèses diagnostiques, construisez le plan de traitement ou vérifiez comment la clinique procède, avec le Dr E, à l’oral ou par écrit.",
  snippetsLabel: "Questions cliniques et Bibliothèque SDB",
  snippets: [
    { said: "Récession localisée sur la 21 : que vérifier en premier ?", icon: "person", tone: "blue", tag: "Revue de cas", meta: "Parodontie", result: "Anamnèse, sondage, mucogingival · la suite" },
    { said: "Comment préparer la salle pour une chirurgie implantaire ?", icon: "calendar", tone: "teal", tag: "Bibliothèque SDB", meta: "Implant Studio", result: "Installation et instruments · qui fait quoi" },
    { said: "Quand traiter en plusieurs séances plutôt qu’en une seule ?", icon: "calendar", tone: "teal", tag: "Plan", meta: "Séquence", result: "La stabilité d’abord · ce qui décide de l’ordre" },
    { said: "Pulpite ou fêlure : comment les distinguer ?", icon: "chat", tone: "violet", tag: "Diagnostic", meta: "Différentiel", result: "Les tests qui tranchent · signes d’alerte" },
    { said: "Quel est notre cycle de stérilisation des pièces à main ?", icon: "care", tone: "violet", tag: "Bibliothèque SDB", meta: "Sécurité clinique", result: "Les étapes dans l’ordre · les contrôles à noter" },
    { said: "Carie profonde près de la pulpe : coiffage indirect ou endodontie ?", icon: "care", tone: "amber", tag: "Diagnostic", meta: "Endodontie", result: "Les signes qui décident · quoi tester d’abord" },
    { said: "Plan de base, avancé ou global pour une denture usée ?", icon: "recall", tone: "rose", tag: "Options", meta: "Plans de traitement", result: "Trois niveaux · avantages et limites de chacun" },
    { said: "Que vérifie l’équipe ortho lors d’une revue ClinCheck ?", icon: "person", tone: "amber", tag: "Bibliothèque SDB", meta: "Ortho Design Boutique", result: "Les étapes de la revue · qui valide" },
    { said: "Quels facteurs augmentent le risque d’échec implantaire ?", icon: "chat", tone: "blue", tag: "Plan", meta: "Implants", result: "Généraux, locaux, occlusaux · comment les peser" },
  ],
  start: "Commencer",
  again: "Reprendre",
  tryAgain: "Réessayer",
  close: "Fermer",
  hint: "Le Dr E vous demandera l’accès au micro. Chaque décision clinique reste à confirmer par vous.",
  permission: {
    denied: "L’accès au micro est bloqué. Autorisez-le dans votre navigateur, puis réessayez.",
    unavailable: "Aucun micro trouvé. Branchez-en un et réessayez.",
    blocked_by_embedder: "Cette page n’autorise pas l’accès au micro.",
  },
  busy: "Vous êtes déjà en appel avec le Dr E dans un autre onglet. Continuez-y, ou terminez d’abord cet appel.",
  stage: { connecting: "Connexion en cours…", ended: "Appel terminé", failed: "Connexion impossible", ready: "Prêt quand vous l’êtes", live: "Dr E, en direct" },
  status: {
    idle: "Prêt", connecting: "Connexion", listening: "À l’écoute", speaking: "Parle",
    ended: "Appel terminé", error: "Problème", userTalking: "Vous écoute",
  },
  controls: {
    mute: "Couper le micro", unmute: "Réactiver le micro", interrupt: "Interrompre l’avatar",
    captionsOn: "Afficher les sous-titres", captionsOff: "Masquer les sous-titres", showMessages: "Afficher les messages",
    hideMessages: "Masquer les messages", end: "Terminer la conversation", confirm: "Terminer l’appel ?",
    keepTalking: "Continuer", endCall: "Terminer",
  },
  messages: {
    title: "Messages", close: "Fermer les messages", empty: "Rien n’a encore été dit. Parlez, ou écrivez ci-dessous.",
    conversation: "Conversation", typeLabel: "Écrire un message", placeholder: (name) => `Écrire au ${name}…`,
    waiting: "Disponible une fois l’appel connecté", enterHint: "Entrée pour envoyer · Maj+Entrée pour aller à la ligne",
    send: "Envoyer le message", youSaid: "Vous avez dit : ", saidBy: (name) => `Le ${name} a dit : `, interrupted: "Interrompu",
  },
  poorConnection: "Connexion faible",
  callTime: (time) => `Durée de l’appel ${time}`,
};

/** The wording for a key: clinicians for the SDB Library's Lounge (`surface=lounge`), patients otherwise. */
export function loungeCopy(dynamicVariables: Record<string, string> | undefined, lang: string | undefined): LoungeCopy {
  if (dynamicVariables?.surface !== "lounge") return patient;
  return lang === "fr" ? clinicianFr : clinicianEn;
}

/** The clinicians' wording in a language: Ask Dr. E's call uses the Lounge's controls with it. */
export function clinicianCopy(lang: string | undefined): LoungeCopy {
  return lang === "fr" ? clinicianFr : clinicianEn;
}

/** The speaker's name as the language writes it. */
export const speakerName = (copy: LoungeCopy) => (copy.lang === "fr" ? "Dr E" : "Dr. E");

const LoungeCopyContext = createContext<LoungeCopy>(patient);

export function LoungeCopyProvider({ copy, children }: { copy: LoungeCopy; children: ReactNode }) {
  return <LoungeCopyContext.Provider value={copy}>{children}</LoungeCopyContext.Provider>;
}

export const useLoungeCopy = () => useContext(LoungeCopyContext);
