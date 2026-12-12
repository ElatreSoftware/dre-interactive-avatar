"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SessionErrorCode, SessionStatus } from "@/avatar";

/** Everything the call screens say, in one language. English unless a CallCopyProvider says otherwise. */
export interface CallCopy {
  status: Record<SessionStatus, string>;
  listeningToYou: string;
  video: { connecting: string; ended: string; failed: string; ready: string };
  tryAgain: string;
  startAgain: string;
  errors: Record<SessionErrorCode, string>;
  notices: { denied: string; unavailable: string; blocked_by_embedder: string; busy: string };
  stage: { resize: string; resizeHint: string; minimise: string; minimiseHint: string; close: string; endAndClose: string };
  mini: { mute: string; unmute: string; muteShort: string; unmuteShort: string; expand: string; expandShort: string; endCall: string };
  transcript: {
    title: string;
    emptyLine1: string;
    emptyLine2: string;
    list: string;
    typeLabel: string;
    placeholder: string;
    send: string;
    youSaid: string;
    avatarSaid: string;
    interrupted: string;
  };
}

export const CALL_COPY_EN: CallCopy = {
  status: { idle: "Ready", connecting: "Connecting", listening: "Listening", speaking: "Speaking", ended: "Call ended", error: "Problem" },
  listeningToYou: "Listening to you",
  video: { connecting: "Connecting you now…", ended: "Call ended", failed: "Couldn't connect", ready: "Ready when you are" },
  tryAgain: "Try again",
  startAgain: "Start again",
  errors: {
    mic_denied: "We need microphone access to talk. Allow it in your browser, then try again.",
    token_failed: "We couldn't start the session. Please try again in a moment.",
    session_start_failed: "The avatar couldn't be reached. Please try again.",
    no_credits: "This avatar is temporarily unavailable. Please check back later.",
    idle_timeout: "The conversation timed out after a pause.",
    max_duration: "This conversation reached its time limit.",
    avatar_unavailable: "This avatar is no longer available.",
    agent_hung_up: "The assistant ended the conversation.",
    connection_lost: "The connection dropped. Please try again.",
    unknown: "Something went wrong. Please try again.",
  },
  notices: {
    denied: "Microphone access is blocked. Allow it in your browser, then try again.",
    unavailable: "We couldn't find a microphone. Plug one in and try again.",
    blocked_by_embedder: "This page hasn't allowed microphone access for the assistant.",
    busy: "You're already in a call with Dr. E in another tab. Carry on there, or end that call first.",
  },
  stage: {
    resize: "Resize",
    resizeHint: "Drag to resize",
    minimise: "Minimise",
    minimiseHint: "Minimise: keep talking in a small player",
    close: "Close",
    endAndClose: "End the call and close",
  },
  mini: {
    mute: "Mute microphone",
    unmute: "Unmute microphone",
    muteShort: "Mute",
    unmuteShort: "Unmute",
    expand: "Back to the full panel",
    expandShort: "Expand",
    endCall: "End call",
  },
  transcript: {
    title: "Transcript",
    emptyLine1: "Say hello — the avatar is listening.",
    emptyLine2: "You can interrupt it any time just by speaking.",
    list: "Conversation transcript",
    typeLabel: "Type a message",
    placeholder: "Type a message…",
    send: "Send message",
    youSaid: "You said: ",
    avatarSaid: "Avatar said: ",
    interrupted: "Interrupted",
  },
};

export const CALL_COPY_FR: CallCopy = {
  status: { idle: "Prêt", connecting: "Connexion", listening: "À l’écoute", speaking: "Parle", ended: "Appel terminé", error: "Problème" },
  listeningToYou: "Vous écoute",
  video: { connecting: "Connexion en cours…", ended: "Appel terminé", failed: "Connexion impossible", ready: "Prêt quand vous l’êtes" },
  tryAgain: "Réessayer",
  startAgain: "Recommencer",
  errors: {
    mic_denied: "L’accès au micro est nécessaire pour parler. Autorisez-le dans votre navigateur, puis réessayez.",
    token_failed: "Impossible de démarrer la conversation. Réessayez dans un instant.",
    session_start_failed: "Impossible de joindre l’avatar. Veuillez réessayer.",
    no_credits: "Cet avatar est momentanément indisponible. Revenez plus tard.",
    idle_timeout: "La conversation s’est arrêtée après une pause.",
    max_duration: "Cette conversation a atteint sa durée maximale.",
    avatar_unavailable: "Cet avatar n’est plus disponible.",
    agent_hung_up: "L’assistant a mis fin à la conversation.",
    connection_lost: "La connexion a été interrompue. Veuillez réessayer.",
    unknown: "Un problème est survenu. Veuillez réessayer.",
  },
  notices: {
    denied: "L’accès au micro est bloqué. Autorisez-le dans votre navigateur, puis réessayez.",
    unavailable: "Aucun micro trouvé. Branchez-en un et réessayez.",
    blocked_by_embedder: "Cette page n’autorise pas l’accès au micro pour l’assistant.",
    busy: "Vous êtes déjà en appel avec le Dr E dans un autre onglet. Continuez-y, ou terminez d’abord cet appel.",
  },
  stage: {
    resize: "Redimensionner",
    resizeHint: "Faites glisser pour redimensionner",
    minimise: "Réduire",
    minimiseHint: "Réduire : continuer à parler dans un petit lecteur",
    close: "Fermer",
    endAndClose: "Terminer l’appel et fermer",
  },
  mini: {
    mute: "Couper le micro",
    unmute: "Réactiver le micro",
    muteShort: "Couper",
    unmuteShort: "Réactiver",
    expand: "Revenir au panneau complet",
    expandShort: "Agrandir",
    endCall: "Terminer l’appel",
  },
  transcript: {
    title: "Transcription",
    emptyLine1: "Dites bonjour : l’avatar vous écoute.",
    emptyLine2: "Vous pouvez l’interrompre à tout moment en parlant.",
    list: "Transcription de la conversation",
    typeLabel: "Écrire un message",
    placeholder: "Écrire un message…",
    send: "Envoyer le message",
    youSaid: "Vous avez dit : ",
    avatarSaid: "L’avatar a dit : ",
    interrupted: "Interrompu",
  },
};

/** The wording for a page language: French for "fr", English otherwise. */
export const callCopyFor = (lang: string | undefined): CallCopy => (lang === "fr" ? CALL_COPY_FR : CALL_COPY_EN);

const CallCopyContext = createContext<CallCopy>(CALL_COPY_EN);

export function CallCopyProvider({ copy, children }: { copy: CallCopy; children: ReactNode }) {
  return <CallCopyContext.Provider value={copy}>{children}</CallCopyContext.Provider>;
}

export const useCallCopy = () => useContext(CallCopyContext);
