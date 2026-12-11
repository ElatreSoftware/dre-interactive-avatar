"use client";

import clsx from "clsx";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useSession } from "@/avatar";
import { CloseIcon } from "@/components/ui/icons";
import { LoungeButton, LoungeIconButton } from "./buttons";
import { CallTimer } from "./CallTimer";
import { LiveCaptions } from "./LiveCaptions";
import { LoungeAvatarVideo } from "./LoungeAvatarVideo";
import { LoungeCallControls } from "./LoungeCallControls";
import { LoungeMessagesPanel } from "./LoungeMessagesPanel";
import { LoungeStatusPill } from "./LoungeStatusPill";
import { PoorConnectionToast } from "./PoorConnectionToast";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

/** How long "Call ended" stays before the lounge goes back to its landing. Errors stay until closed. */
const CLOSE_AFTER_END_MS = 3_000;
/** Matches `stageOut` in the stylesheet. */
const LEAVE_ANIMATION_MS = 220;

export interface LoungeCallStageProps {
  /** Dr. E's name: the dialog's label and the speaker in Messages. */
  title: string;
  /** The call is over and its screen is done with: back to the landing. */
  onClose: () => void;
  /** Overridable for tests. */
  closeAfterEndMs?: number;
}

/**
 * The call, filling the frame. Ported from dre-web-app's AvatarCallStage in
 * its full-screen form: Dr. E in the middle with the floating controls and
 * live captions, the status and call time along the top, and Messages as a
 * drawer on the right (a sheet from below on a narrow frame).
 *
 * Left out on purpose: the corner panel and the minimise button (there are no
 * other pages for the call to carry on over), the X-ray dialog and menu, and
 * Background tasks.
 */
export function LoungeCallStage({ title, onClose, closeAfterEndMs = CLOSE_AFTER_END_MS }: LoungeCallStageProps) {
  const { status, error, startSession, stopSession, isStreamReady } = useSession();
  const copy = useLoungeCopy();
  const stageRef = useRef<HTMLDivElement>(null);
  const [areCaptionsOn, setAreCaptionsOn] = useState(true);
  const [isMessagesOpen, setIsMessagesOpen] = useState(false);
  const [isConfirmingEnd, setIsConfirmingEnd] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isFinished = status === "ended" || status === "error";
  // The drawer waits for Dr. E: it never sits beside a stage that is still connecting.
  const hasVideo = isStreamReady || status === "ended";
  const isPanelOpen = hasVideo && isMessagesOpen;

  // Messages comes up beside Dr. E the moment he appears — on every call, "Talk again" included — and is put away
  // with the call when it ends. Adjusted while rendering, on the change itself, rather than in effects: closing it by
  // hand mid-call must stay closed.
  const [wasReady, setWasReady] = useState(isStreamReady);
  if (wasReady !== isStreamReady) {
    setWasReady(isStreamReady);
    if (isStreamReady) setIsMessagesOpen(true);
  }
  const [wasFinished, setWasFinished] = useState(isFinished);
  if (wasFinished !== isFinished) {
    setWasFinished(isFinished);
    if (isFinished) {
      setIsMessagesOpen(false);
      setIsConfirmingEnd(false);
    }
  }

  /**
   * Starts a fresh call from the end screen. The session layer keeps hold of a
   * session the avatar or server ended (only `stopSession` lets go of it), and
   * refuses to start while it holds one — so a bare `startSession` here did
   * nothing after Dr. E hung up or the call timed out. Releasing it first makes
   * "Talk again" and "Try again" work in every case.
   */
  const startAgain = useCallback(async () => {
    await stopSession();
    await startSession();
  }, [startSession, stopSession]);

  /** Plays the exit animation, then closes. Reduced motion skips straight to closing. */
  const requestClose = useCallback(() => {
    if (leaveTimer.current) return;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      onClose();
      return;
    }
    setIsConfirmingEnd(false);
    setIsLeaving(true);
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = null;
      onClose();
    }, LEAVE_ANIMATION_MS);
  }, [onClose]);

  useEffect(
    () => () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
    },
    [],
  );

  // Mount-only: taking focus on every render would snatch it back from the end-call question.
  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
  }, []);

  // A clean end goes back to the landing by itself. An error stays, so it can be read and retried.
  useEffect(() => {
    if (status !== "ended") return;
    const timer = setTimeout(requestClose, closeAfterEndMs);
    return () => clearTimeout(timer);
  }, [status, requestClose, closeAfterEndMs]);

  // Escape asks to end the call; while asking, Escape takes the question back — reaching for the usual "never mind"
  // key must not do the very thing being asked about.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || isFinished) return;
    event.stopPropagation();
    setIsConfirmingEnd((asking) => !asking);
  };

  return (
    <div className={styles.stageWrap} lang={copy.lang} data-theme={copy.theme}>
      <div
        ref={stageRef}
        tabIndex={-1}
        role="dialog"
        aria-label={title}
        onKeyDown={onKeyDown}
        className={clsx(
          styles.stage,
          isPanelOpen && styles.stageWithSheet,
          isLeaving ? styles.stageOut : styles.stageIn,
        )}
      >
        <div className={styles.stageMain}>
          <LoungeAvatarVideo onElement={setVideoElement} />

          <div className={styles.stageTop}>
            {/* Until Dr. E appears there is only the "Connecting" notice in the middle. */}
            {hasVideo ? <LoungeStatusPill /> : <span />}
            {hasVideo ? (
              <div className={styles.titlePill}>
                <span aria-hidden className={clsx(styles.recDot, !isFinished && styles.recDotLive)} />
                <CallTimer />
              </div>
            ) : null}
          </div>

          <PoorConnectionToast />

          {areCaptionsOn && !isFinished && !isConfirmingEnd ? <LiveCaptions mediaElement={videoElement} /> : null}

          {isFinished ? (
            <div className={styles.finished}>
              {error ? (
                <p role="alert" className={styles.errorText}>
                  {error.message}
                </p>
              ) : null}
              {!error || error.retryable ? (
                <LoungeButton size="lg" onClick={() => void startAgain()}>
                  {error ? copy.tryAgain : copy.again}
                </LoungeButton>
              ) : null}
              <LoungeButton variant="ghostOnDark" onClick={requestClose}>
                {copy.close}
              </LoungeButton>
            </div>
          ) : (
            <LoungeCallControls
              areCaptionsOn={areCaptionsOn}
              onToggleCaptions={() => setAreCaptionsOn((on) => !on)}
              areMessagesOpen={isPanelOpen}
              onToggleMessages={() => setIsMessagesOpen((open) => !open)}
              isConfirmingEnd={isConfirmingEnd}
              onRequestEnd={() => setIsConfirmingEnd(true)}
              onCancelEnd={() => setIsConfirmingEnd(false)}
              onEnd={requestClose}
            />
          )}
        </div>

        {isPanelOpen ? (
          <aside aria-labelledby="lounge-messages-title" className={styles.messagesAside}>
            <div className={styles.panelHead}>
              <h2 id="lounge-messages-title" className={styles.panelTitle}>
                {copy.messages.title}
              </h2>
              <LoungeIconButton label={copy.messages.close} onClick={() => setIsMessagesOpen(false)}>
                <CloseIcon />
              </LoungeIconButton>
            </div>
            <LoungeMessagesPanel speakerName={title} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
