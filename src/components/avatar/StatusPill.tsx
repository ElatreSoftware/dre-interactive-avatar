"use client";

import { useCallCopy } from "./callCopy";

import clsx from "clsx";
import { useSession, useVoiceChat, type SessionStatus } from "@/avatar";

const DOT: Record<SessionStatus, string> = {
  idle: "bg-white/50",
  connecting: "bg-amber-400 animate-pulse motion-reduce:animate-none",
  listening: "bg-emerald-400",
  speaking: "bg-sky-400 animate-pulse motion-reduce:animate-none",
  ended: "bg-white/50",
  error: "bg-rose-400",
};

/**
 * Announced politely rather than assertively: status flips on every turn, and
 * an assertive region would interrupt the screen reader constantly.
 */
export function StatusPill({ className }: { className?: string }) {
  const { status } = useSession();
  const { isUserTalking } = useVoiceChat();
  const copy = useCallCopy();

  // What the user is doing beats what the avatar is doing.
  const effective = isUserTalking && status !== "connecting" ? "listening" : status;
  const label = copy.status[effective];
  const dot = DOT[effective];

  return (
    <p
      role="status"
      aria-live="polite"
      data-status={status}
      className={clsx(
        "inline-flex items-center gap-2 rounded-full bg-brand-950/70 px-3 py-1.5 text-xs font-medium text-white shadow-sm ring-1 ring-white/10 backdrop-blur-md",
        className,
      )}
    >
      <span aria-hidden className={clsx("h-1.5 w-1.5 rounded-full", dot)} />
      {isUserTalking ? copy.listeningToYou : label}
    </p>
  );
}
