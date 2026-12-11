"use client";

import clsx from "clsx";
import { useSession, useVoiceChat, type SessionStatus } from "@/avatar";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

const DOT: Record<SessionStatus, string | undefined> = {
  idle: undefined,
  connecting: clsx(styles.dotConnecting, styles.pulse),
  listening: styles.dotListening,
  speaking: clsx(styles.dotSpeaking, styles.pulse),
  ended: undefined,
  error: styles.dotError,
};

/**
 * Where the call is. Announced politely rather than assertively: status flips
 * on every turn, and an assertive region would interrupt the screen reader
 * constantly.
 */
export function LoungeStatusPill() {
  const copy = useLoungeCopy();
  const { status } = useSession();
  const { isUserTalking } = useVoiceChat();

  // What the visitor is doing beats what Dr. E is doing.
  const effective = isUserTalking && status !== "connecting" ? "listening" : status;
  const label = copy.status[effective];
  const dot = DOT[effective];

  return (
    <p role="status" aria-live="polite" data-status={status} className={styles.statusPill}>
      <span aria-hidden className={clsx(styles.statusDot, dot)} />
      {isUserTalking ? copy.status.userTalking : label}
    </p>
  );
}
