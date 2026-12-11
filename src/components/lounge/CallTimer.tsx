"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/avatar";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

/** 75 -> "01:15"; from an hour on, "1:02:03". */
export function formatCallTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const rest = `${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

interface Clock {
  sessionId: string;
  startedAt: number;
  now: number;
}

/**
 * How long the call has been running, counted from the moment Dr. E appears.
 * Stops (and holds its last reading) when the call ends.
 *
 * Unlike the web app's, the start time lives in the component: the lounge has
 * no floating widget for the call to move into, so nothing outside this one
 * view needs to keep the clock. Every reading comes from a timer callback, so
 * no state is set synchronously inside the effect.
 */
export function CallTimer() {
  const copy = useLoungeCopy();
  const { sessionId, isStreamReady, status } = useSession();
  const [clock, setClock] = useState<Clock | null>(null);
  const isOver = status === "ended" || status === "error";
  const isRunning = Boolean(sessionId && isStreamReady) && !isOver;

  useEffect(() => {
    if (!isRunning || !sessionId) return;
    const tick = () => {
      const now = Date.now();
      setClock((current) =>
        current?.sessionId === sessionId ? { ...current, now } : { sessionId, startedAt: now, now },
      );
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [isRunning, sessionId]);

  // A clock from an earlier call reads zero until this one's first tick; after the end it holds its last reading.
  const isThisCall = clock !== null && clock.sessionId === sessionId && (isRunning || isOver);
  const seconds = isThisCall ? (clock.now - clock.startedAt) / 1000 : 0;

  const text = formatCallTime(seconds);
  return (
    <span role="timer" aria-label={copy.callTime(text)} className={styles.callTimer}>
      {text}
    </span>
  );
}
