"use client";

import { useCallCopy } from "./callCopy";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useSession } from "@/avatar";
import { Button } from "@/components/ui/Button";
import { CloseIcon, MinimizeIcon } from "@/components/ui/icons";
import { LiveCaptions } from "@/components/lounge/LiveCaptions";
import { AvatarVideo } from "./AvatarVideo";
import { CallControls } from "./CallControls";
import { LoungeCallControls } from "@/components/lounge/LoungeCallControls";
import { ConnectionQualityDot } from "./ConnectionQualityDot";
import { StatusPill } from "./StatusPill";
import { TranscriptPanel } from "./TranscriptPanel";
import { usePointerDrag, type DragHandler } from "./usePointerDrag";

const CLOSE_AFTER_END_MS = 3_000;

/** Matches `stage-out` in globals.css. */
const LEAVE_ANIMATION_MS = 220;

export interface AvatarCallStageProps {
  title: string;
  onClose: () => void;
  /** Closed from outside (the page or the host): plays the exit animation. */
  isLeaving?: boolean;
  allowTextInput?: boolean;
  showTranscript?: boolean;
  poster?: string;
  /** Played until the stream is ready (AvatarVideo). */
  loopVideo?: string;
  /** Open the transcript from the start (it is closed by default). */
  defaultTranscriptOpen?: boolean;
  /** Offers a minimise button: the call goes on in a small player. */
  onMinimize?: () => void;
  /** Offers a resize handle on the panel's top corner (the embedder resizes the frame). */
  onResize?: DragHandler;
  /** Subtitles over the video that follow the avatar's voice, phrase by phrase (the Lounge's LiveCaptions). */
  liveCaptions?: boolean;
}

/**
 * The call itself: a large avatar with floating controls, and the transcript
 * beside it on a wide screen or below it on a narrow one.
 *
 * No scrim behind the panel. The widget is usually inside an iframe sized to
 * the panel, where a tinted backdrop is not "the page behind, dimmed" — it is
 * a grey border drawn around the call.
 *
 * The padding is transparent, and it is what makes the rounded corners read:
 * flush against the edge of the frame, the curve is clipped on two sides and
 * the result looks like an uneven gap rather than a rounded panel.
 */
export function AvatarCallStage({
  title,
  onClose,
  allowTextInput = true,
  showTranscript = true,
  poster,
  loopVideo,
  defaultTranscriptOpen = false,
  onMinimize,
  onResize,
  liveCaptions = false,
  isLeaving: isClosingFromOutside = false,
}: AvatarCallStageProps) {
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const resizeDrag = usePointerDrag(onResize);
  const { status, error, startSession, isStreamReady } = useSession();
  const copy = useCallCopy();
  const stageRef = useRef<HTMLDivElement>(null);
  // Off by default: the avatar is the point, and a transcript opened by
  // default takes half the frame from it on a phone-sized embed.
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  // The subtitles over the video (liveCaptions): on until turned off from the controls.
  const [areCaptionsOn, setAreCaptionsOn] = useState(true);
  // Asked for open: it opens once the avatar is on screen, not while connecting or after a failure. Set while
  // rendering (React's "adjust state when a prop changes").
  const [hasAutoOpened, setHasAutoOpened] = useState(false);
  if (defaultTranscriptOpen && isStreamReady && !hasAutoOpened) {
    setHasAutoOpened(true);
    setIsTranscriptOpen(true);
  }
  const [isConfirmingEnd, setIsConfirmingEnd] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Plays the exit animation, then closes.
   *
   * Reduced motion skips straight to closing — an animation nobody asked to
   * see is worse than no animation, and it would only delay them leaving.
   */
  const requestClose = useCallback(() => {
    if (leaveTimer.current) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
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

  // Mount-only: taking focus again on every re-render would snatch it back
  // from the end-call prompt the moment that prompt opened.
  useEffect(() => {
    // Without preventScroll the browser scrolls the panel's clipped contents to show it, and when the panel comes
    // back from the small player (the frame still small, then growing) that scroll stays: Dr. E's head cut off at
    // the top and an empty strip at the bottom. Reset too, in case anything else scrolled it.
    stageRef.current?.focus({ preventScroll: true });
    if (stageRef.current) stageRef.current.scrollTop = 0;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Escape backs out of the confirmation first. Otherwise reaching for the
      // usual "never mind" key would do the very thing being confirmed.
      if (isConfirmingEnd) {
        setIsConfirmingEnd(false);
        return;
      }
      requestClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [requestClose, isConfirmingEnd]);

  // Errors stay on screen so the user can read them and retry.
  useEffect(() => {
    if (status !== "ended") return;
    const timer = setTimeout(requestClose, CLOSE_AFTER_END_MS);
    return () => clearTimeout(timer);
  }, [status, requestClose]);

  const transcriptVisible = showTranscript && isTranscriptOpen;
  const isFinished = status === "ended" || status === "error";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        ref={stageRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx(
          "relative flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-surface shadow-2xl ring-1 ring-brand-900/10 focus-visible:outline-2 focus-visible:outline-brand-500 md:flex-row",
          isLeaving || isClosingFromOutside ? "animate-stage-out" : "animate-stage-in",
        )}
      >
        {onResize ? (
          <div
            {...resizeDrag}
            role="separator"
            aria-label={copy.stage.resize}
            title={copy.stage.resizeHint}
            className="absolute left-0 top-0 z-20 h-6 w-6 cursor-nwse-resize touch-none"
          >
            <span aria-hidden="true" className="absolute left-2 top-2 h-2.5 w-2.5 rounded-tl-md border-l-2 border-t-2 border-white/80" />
          </div>
        ) : null}
        {/* Stage. Stacked over the transcript (a narrow panel), the video keeps Dr. E's square frame, so he is never
            cut off, capped so the transcript keeps room; the transcript takes the rest. Alone, or side by side on a
            wide screen, it fills. */}
        <div
          className={clsx(
            "relative flex min-w-0 flex-col",
            transcriptVisible
              ? "aspect-square max-h-[64%] shrink-0 md:aspect-auto md:max-h-none md:min-h-0 md:flex-1 md:shrink"
              : "min-h-0 flex-1",
          )}
        >
          <AvatarVideo poster={poster} loopVideo={loopVideo} onElement={setVideoElement} className="h-full w-full" />

          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-5">
            <div className="pointer-events-auto flex items-center gap-2">
              <StatusPill />
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-full bg-brand-950/70 px-3 py-2 ring-1 ring-white/10 backdrop-blur-md">
                <ConnectionQualityDot />
                <span className="text-xs font-medium text-white">{title}</span>
              </div>
              {onMinimize ? (
                <button
                  type="button"
                  onClick={onMinimize}
                  aria-label={copy.stage.minimise}
                  title={copy.stage.minimiseHint}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-950/70 text-white ring-1 ring-white/10 backdrop-blur-md hover:bg-brand-950/90 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <MinimizeIcon />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => (isFinished ? requestClose() : setIsConfirmingEnd(true))}
                aria-label={copy.stage.close}
                title={isFinished ? copy.stage.close : copy.stage.endAndClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-950/70 text-white ring-1 ring-white/10 backdrop-blur-md hover:bg-brand-950/90 focus-visible:outline-2 focus-visible:outline-white"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          {liveCaptions && areCaptionsOn && !isFinished && !isConfirmingEnd ? (
            <LiveCaptions mediaElement={videoElement} />
          ) : null}

          {isFinished ? (
            <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 p-6">
              {error ? (
                <p role="alert" className="text-center text-sm font-medium text-white">
                  {copy.errors[error.code] ?? error.message}
                </p>
              ) : null}
              {!error || error.retryable ? (
                <Button size="lg" onClick={() => void startSession()}>
                  {error ? copy.tryAgain : copy.startAgain}
                </Button>
              ) : null}
            </div>
          ) : liveCaptions ? (
            // With live captions (Ask Dr. E), the Lounge's own controls, so both calls look and work the same:
            // captions on and off, and the messages (this transcript).
            <LoungeCallControls
              areCaptionsOn={areCaptionsOn}
              onToggleCaptions={() => setAreCaptionsOn((on) => !on)}
              areMessagesOpen={transcriptVisible}
              onToggleMessages={() => setIsTranscriptOpen((open) => !open)}
              isConfirmingEnd={isConfirmingEnd}
              onRequestEnd={() => setIsConfirmingEnd(true)}
              onCancelEnd={() => setIsConfirmingEnd(false)}
              onEnd={requestClose}
            />
          ) : (
            <CallControls
              isTranscriptOpen={transcriptVisible}
              onToggleTranscript={() => setIsTranscriptOpen((open) => !open)}
              showTranscriptToggle={showTranscript}
              isConfirmingEnd={isConfirmingEnd}
              onRequestEnd={() => setIsConfirmingEnd(true)}
              onCancelEnd={() => setIsConfirmingEnd(false)}
              onEnd={requestClose}
            />
          )}
        </div>

        {/* Transcript: a column beside the video when there is room, and a
            panel under it when there is not. It used to be `hidden md:flex`,
            which meant the toggle did nothing at all in a 440px-wide embed —
            the button worked, the panel simply could not appear. */}
        {transcriptVisible ? (
          <aside className="flex min-h-0 flex-1 flex-col border-t border-brand-100 md:flex-none md:basis-80 md:border-l md:border-t-0 xl:basis-96">
            <TranscriptPanel allowTextInput={allowTextInput} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
