// Ported from dre-web-app VideoAvatarWidget/LiveCaptions.tsx; behaviour unchanged.
"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { MessageSender, useAvatarContext, useChatHistory } from "@/avatar";
import { splitCues } from "./captionCues";
import { captionDebug } from "./captionDebug";
import {
  calibratePace,
  DEFAULT_MS_PER_CHAR,
  INITIAL_TIMELINE,
  stepTimeline,
  type Timeline,
} from "./captionTimeline";
import { useVoiceMeter } from "./useVoiceMeter";
import styles from "./LoungeCall.module.css";

/** How long the last cue stays after the voice stops, so it does not vanish mid-read. */
const AVATAR_LINGER_MS = 700;
/** The user's own words arrive after they were said; shown briefly as confirmation. */
const USER_LINGER_MS = 2_200;
const TICK_MS = 50;
/** The longest real pause in the recordings was under two seconds. Longer than this is the meter, not the voice. */
const MAX_BELIEVABLE_SILENCE_MS = 2_500;

/** The voice's measured pace, kept for the whole visit so later answers start from it. */
let measuredMsPerChar = DEFAULT_MS_PER_CHAR;

interface Progress {
  id: string | null;
  /** Which cue is on screen. */
  index: number;
  /** True once the avatar's voice has started on this message. */
  started: boolean;
}

/**
 * Subtitles over the video, the way a film shows them: one short phrase at a
 * time, plain text with no box, there while it is being said and gone after.
 *
 * The avatar's text arrives before its audio. Showing it on arrival put the
 * words on screen ahead of the voice, so the avatar's cues are driven by the
 * voice instead: nothing shows until it starts speaking, and they clear when it
 * stops. In between, `captionTimeline` follows the audio itself, which is what
 * keeps a long answer from drifting.
 */
export function LiveCaptions({ mediaElement }: { mediaElement: HTMLMediaElement | null }) {
  const messages = useChatHistory();
  const { isAvatarTalking } = useAvatarContext();
  const meter = useVoiceMeter(mediaElement);

  const current = messages.length > 0 ? messages[messages.length - 1] : undefined;
  const currentId = current?.id ?? null;
  const isAvatar = current?.sender === MessageSender.AVATAR;
  const text = current?.message ?? "";
  const cues = splitCues(text);
  const lastIndex = cues.length - 1;

  const [progress, setProgress] = useState<Progress>({ id: null, index: 0, started: false });
  const index = progress.id === currentId ? Math.min(progress.index, Math.max(lastIndex, 0)) : 0;
  const started = progress.id === currentId && progress.started;

  // The voice starting is what puts the first cue on screen. Set while rendering rather than in an effect (React's
  // "adjust state when a prop changes" pattern): this repo's hooks lint forbids setState in an effect body, and it
  // saves a render with the caption missing.
  if (isAvatar && currentId !== null && !started && isAvatarTalking) {
    setProgress({ id: currentId, index: 0, started: true });
  }

  const currentCue = cues[index] ?? "";

  // The ticker reads these through refs so a re-render never restarts it.
  const cuesRef = useRef(cues);
  const textLengthRef = useRef(text.length);
  const isFinalRef = useRef(false);
  useEffect(() => {
    cuesRef.current = cues;
    textLengthRef.current = text.length;
    isFinalRef.current = current !== undefined && !current.isPartial;
  });
  const timelineRef = useRef<{ id: string | null; state: Timeline; voicedMs: number }>({
    id: null,
    state: INITIAL_TIMELINE,
    voicedMs: 0,
  });

  // Follow the voice: tick while it is talking, and learn its pace when it stops.
  useEffect(() => {
    if (!isAvatar || currentId === null || !started || !isAvatarTalking) return;
    if (timelineRef.current.id !== currentId)
      timelineRef.current = { id: currentId, state: INITIAL_TIMELINE, voicedMs: 0 };

    let last = performance.now();
    let silentForMs = 0;
    const counts = { voiced: 0, silent: 0, unknown: 0 };
    let lastReport = last;
    const timer = setInterval(() => {
      const now = performance.now();
      // A throttled background tab must not jump the subtitles ahead.
      const dt = Math.min(now - last, TICK_MS * 5);
      last = now;

      let voice = meter.sample();
      silentForMs = voice === "silent" ? silentForMs + dt : 0;
      // The avatar is talking but nothing is heard: stop trusting the
      // meter and keep time by the clock, so the subtitles never freeze.
      if (silentForMs > MAX_BELIEVABLE_SILENCE_MS) voice = "unknown";
      const entry = timelineRef.current;
      const next = stepTimeline(entry.state, cuesRef.current, dt, voice, measuredMsPerChar);
      if (voice === "voiced") entry.voicedMs += dt;
      const moved = next.index !== entry.state.index;
      entry.state = next;
      if (moved) setProgress({ id: currentId, index: next.index, started: true });

      counts[voice] += 1;
      if (now - lastReport >= 1_000) {
        const level = meter.level();
        captionDebug("meter", {
          ...counts,
          rms: Number(level.rms.toFixed(4)),
          peak: Number(level.peak.toFixed(4)),
          audio: level.state,
          cue: next.index,
          pace: Math.round(measuredMsPerChar),
        });
        counts.voiced = 0;
        counts.silent = 0;
        counts.unknown = 0;
        lastReport = now;
      }
    }, TICK_MS);

    return () => {
      clearInterval(timer);
      // Only a whole, finished answer says how fast the voice reads.
      const entry = timelineRef.current;
      if (
        entry.id === currentId &&
        isFinalRef.current &&
        entry.state.index >= cuesRef.current.length - 1
      ) {
        measuredMsPerChar = calibratePace(measuredMsPerChar, entry.voicedMs, textLengthRef.current);
      }
    };
  }, [isAvatar, currentId, started, isAvatarTalking, meter]);

  // What has finished lingering: the avatar's silence, or the user's last line.
  const lingerKey = isAvatar ? `${currentId}:${index}` : `${currentId}:${text.length}`;
  const [clearedKey, setClearedKey] = useState<string | null>(null);
  const isWaitingToClear =
    current !== undefined && (isAvatar ? started && !isAvatarTalking : !current.isPartial);
  useEffect(() => {
    if (!isWaitingToClear) return;
    const timer = setTimeout(
      () => setClearedKey(lingerKey),
      isAvatar ? AVATAR_LINGER_MS : USER_LINGER_MS,
    );
    return () => clearTimeout(timer);
  }, [isWaitingToClear, lingerKey, isAvatar]);

  // Debug trace (see captionDebug.ts): when text arrives, when the voice starts
  // and stops, and when each subtitle goes up.
  useEffect(() => {
    if (currentId !== null)
      captionDebug("text", {
        id: currentId,
        sender: current?.sender,
        partial: current?.isPartial,
        chars: text.length,
        cues: cues.length,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, text.length, current?.isPartial]);
  useEffect(() => {
    captionDebug(isAvatarTalking ? "talk_start" : "talk_stop", { id: currentId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAvatarTalking]);
  useEffect(() => {
    if (isAvatar && started)
      captionDebug("cue", { id: currentId, index, of: cues.length, text: currentCue });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAvatar, started, currentId, index]);

  if (!current || cues.length === 0) return null;
  // Before the voice starts there is nothing to show, not an empty box.
  if (isAvatar && !started) return null;

  // The user's words: always the newest phrase, since they have already been said.
  const cue = isAvatar ? currentCue : cues[lastIndex];
  const isCleared = isWaitingToClear && clearedKey === lingerKey;

  return (
    <div
      className={clsx(styles.captions, isCleared && styles.captionsCleared)}
      data-testid="avatar-captions"
      data-speaker={current.sender}
    >
      {/* Screen readers get each finished line once, not cue by cue. */}
      <p className={styles.srOnly} aria-live="polite">
        {current.isPartial ? "" : text}
      </p>
      {/* Keyed by the cue so each new phrase fades in on its own. */}
      <p
        key={cue}
        aria-hidden
        className={clsx(styles.captionText, !isAvatar && styles.captionTextUser)}
      >
        {cue}
      </p>
    </div>
  );
}
