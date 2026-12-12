"use client";

import { useCallCopy } from "./callCopy";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { requestMicrophoneAccess, useSession } from "@/avatar";
import type { MicrophonePermission } from "@/avatar";
import { AvatarCallStage } from "./AvatarCallStage";
import { AvatarIntro, type AvatarIntroContent } from "./AvatarIntro";
import { AvatarLauncher } from "./AvatarLauncher";
import { AvatarMiniStage } from "./AvatarMiniStage";
import type { DragPhase } from "./usePointerDrag";
import { holdCallLine, isCallLiveElsewhere } from "@/avatar/oneCall";

export interface InteractiveAvatarProps {
  title?: string;
  /** Start the session as soon as the stage opens. */
  autoStart?: boolean;
  allowTextInput?: boolean;
  showTranscript?: boolean;
  poster?: string;
  launcherLabel?: string;
  className?: string;
  /** Told whenever the stage opens or closes. */
  onOpenChange?: (isOpen: boolean) => void;
  /**
   * Told how much room the widget needs. An embedder sizes its frame from
   * this — including for the permission notice, which is taller than the
   * launcher it sits above.
   */
  onLayoutChange?: (layout: "collapsed" | "notice" | "expanded" | "mini") => void;
  /**
   * The embedder moves or resizes the frame. Given, the call can be minimised
   * to a player dragged anywhere, and the panel gets a resize handle.
   */
  onDrag?: (mode: "move" | "resize", phase: DragPhase, dx: number, dy: number) => void;
  /** Open the transcript when a call starts (it is closed by default). */
  defaultTranscriptOpen?: boolean;
  /** The outcome of the microphone prompt — the one thing only this component sees. */
  onPermission?: (permission: MicrophonePermission) => void;
  /**
   * Lets an embedder open or close the call from outside — the host page's
   * `DreWidget.open()`. Opening this way still goes through the microphone
   * prompt; there is no back door that skips it.
   */
  controlRef?: Ref<AvatarControl>;
  /**
   * A screen before the call (AvatarIntro): the avatar on a loop, questions
   * to start with and a message box. Opening shows it; the microphone prompt
   * and the call wait until the visitor picks something there.
   */
  intro?: AvatarIntroContent;
}

export interface AvatarControl {
  open: () => void;
  close: () => void;
}

// The notices for a refused microphone are in callCopy (notices). "blocked_by_embedder" blames the page's iframe
// tag, not the visitor: nothing they do will fix it.

/**
 * The drop-in widget: a small corner button that opens a full avatar call.
 *
 * Permission is settled before the stage opens, so the user never watches a
 * call spin up only to die on a prompt they haven't answered yet.
 */
/** Matches `stage-out` in globals.css. */
const LEAVE_ANIMATION_MS = 220;

export function InteractiveAvatar({
  title = "AI Assistant",
  autoStart = true,
  allowTextInput = true,
  showTranscript = true,
  poster,
  launcherLabel,
  className,
  onOpenChange,
  onLayoutChange,
  onPermission,
  controlRef,
  intro,
  onDrag,
  defaultTranscriptOpen = false,
}: InteractiveAvatarProps) {
  const copy = useCallCopy();
  const [isMinimized, setIsMinimized] = useState(false);
  const onMove = useCallback((phase: DragPhase, dx: number, dy: number) => onDrag?.("move", phase, dx, dy), [onDrag]);
  const onResize = useCallback((phase: DragPhase, dx: number, dy: number) => onDrag?.("resize", phase, dx, dy), [onDrag]);
  const { isActive, status, startSession, stopSession } = useSession();
  // A call that ends while minimised comes back to the full panel, where its end (or error) is shown.
  if (isMinimized && (status === "ended" || status === "error")) setIsMinimized(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isIntroOpen, setIsIntroOpen] = useState(false);

  // While a call is going, other tabs of the site see it (oneCall) and do not start a second one.
  useEffect(() => {
    if (!isActive) return;
    return holdCallLine();
  }, [isActive]);

  const handleStart = useCallback(async (firstMessage?: string) => {
    setNotice(null);
    if (!isActive && isCallLiveElsewhere()) {
      setNotice(copy.notices.busy);
      return;
    }
    setIsRequesting(true);
    try {
      const permission = await requestMicrophoneAccess();
      onPermission?.(permission);
      if (permission !== "granted") {
        setNotice(copy.notices[permission]);
        return;
      }
      setIsIntroOpen(false);
      setIsOpen(true);
      onOpenChange?.(true);
      if (autoStart || firstMessage) void startSession(firstMessage ? { firstMessage } : undefined);
    } finally {
      setIsRequesting(false);
    }
  }, [autoStart, copy, isActive, onOpenChange, onPermission, startSession]);

  const handleOpen = useCallback(async () => {
    if (!intro) return handleStart();
    if (isOpen || isIntroOpen) return;
    setNotice(null);
    setIsIntroOpen(true);
    onOpenChange?.(true);
  }, [handleStart, intro, isIntroOpen, isOpen, onOpenChange]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setIsMinimized(false);
    setIsIntroOpen(false);
    setNotice(null);
    onOpenChange?.(false);
    if (isActive) void stopSession();
  }, [isActive, onOpenChange, stopSession]);

  // Closing from the intro's own close button or from the page (DreWidget.close): the panel plays its exit
  // animation (stage-out, 220ms) first, then the frame collapses, instead of the panel vanishing at once.
  const [isLeaving, setIsLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeSmoothly = useCallback(() => {
    if (leaveTimer.current) return;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || isMinimized || !(isOpen || isIntroOpen)) {
      handleClose();
      return;
    }
    setIsLeaving(true);
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = null;
      setIsLeaving(false);
      handleClose();
    }, LEAVE_ANIMATION_MS);
  }, [handleClose, isIntroOpen, isMinimized, isOpen]);
  useEffect(() => () => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
  }, []);

  useEffect(() => {
    onLayoutChange?.(
      isOpen && isMinimized
          ? "mini"
          : isOpen || isIntroOpen
            ? "expanded"
            : notice
              ? "notice"
              : "collapsed",
    );
  }, [isOpen, isIntroOpen, isMinimized, notice, onLayoutChange]);

  useImperativeHandle(
    controlRef,
    () => ({
      open: () => {
        // Asked to open while still closing: stay open instead of closing and then opening again.
        if (leaveTimer.current) {
          clearTimeout(leaveTimer.current);
          leaveTimer.current = null;
          setIsLeaving(false);
          return;
        }
        void handleOpen();
      },
      close: closeSmoothly,
    }),
    [handleOpen, closeSmoothly],
  );

  if (isIntroOpen && intro) {
    return (
      <AvatarIntro
        title={title}
        content={intro}
        poster={poster}
        onStart={(firstMessage) => void handleStart(firstMessage)}
        onClose={closeSmoothly}
        isLeaving={isLeaving}
        isBusy={isRequesting}
        notice={notice}
      />
    );
  }

  if (isOpen && isMinimized) {
    return (
      <AvatarMiniStage
        title={title}
        poster={poster}
        loopVideo={intro?.video}
        onRestore={() => setIsMinimized(false)}
        onEnd={handleClose}
        onMove={onDrag ? onMove : undefined}
      />
    );
  }

  if (isOpen) {
    return (
      <AvatarCallStage
        title={title}
        onClose={handleClose}
        isLeaving={isLeaving}
        allowTextInput={allowTextInput}
        showTranscript={showTranscript}
        poster={poster}
        loopVideo={intro?.video}
        defaultTranscriptOpen={defaultTranscriptOpen}
        liveCaptions={Boolean(intro)}
        onMinimize={onDrag ? () => setIsMinimized(true) : undefined}
        onResize={onDrag ? onResize : undefined}
      />
    );
  }

  return (
    <AvatarLauncher
      onClick={() => void handleOpen()}
      label={launcherLabel}
      isBusy={isRequesting}
      notice={notice}
      className={className}
    />
  );
}
