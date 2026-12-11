"use client";

import { useEffect, useRef } from "react";
import { useAvatarActions, useSession, useVoiceChat } from "@/avatar";
import { ChatIcon, MicIcon, MicOffIcon, PhoneOffIcon, StopIcon, SubtitlesIcon } from "@/components/ui/icons";
import { LoungeButton, LoungeIconButton } from "./buttons";
import styles from "./LoungeCall.module.css";
import { useLoungeCopy } from "./copy";

export interface LoungeCallControlsProps {
  areCaptionsOn: boolean;
  onToggleCaptions: () => void;
  areMessagesOpen: boolean;
  onToggleMessages: () => void;
  /** True while the end-call question is showing. Owned by the stage, so Escape can take it back. */
  isConfirmingEnd: boolean;
  onRequestEnd: () => void;
  onCancelEnd: () => void;
  onEnd: () => void;
}

/**
 * A floating pill over the video, the way a video-call UI reads. The web
 * app's controls minus the X-ray menu and Background tasks, which need a
 * signed-in clinic.
 */
export function LoungeCallControls({
  areCaptionsOn,
  onToggleCaptions,
  areMessagesOpen,
  onToggleMessages,
  isConfirmingEnd,
  onRequestEnd,
  onCancelEnd,
  onEnd,
}: LoungeCallControlsProps) {
  const copy = useLoungeCopy();
  const { status } = useSession();
  const { isMuted, toggleMute } = useVoiceChat();
  const { interrupt } = useAvatarActions();
  const isLive = status === "listening" || status === "speaking";

  // Focused explicitly rather than with `autoFocus`: the question replaces the pill in place, and the keyboard should
  // land on the safe answer.
  const keepTalkingRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isConfirmingEnd) keepTalkingRef.current?.focus({ preventScroll: true });
  }, [isConfirmingEnd]);

  if (isConfirmingEnd) {
    return (
      <div className={styles.controlsWrap}>
        <div role="dialog" aria-label={copy.controls.confirm} className={styles.confirm}>
          <p>{copy.controls.confirm}</p>
          <div className={styles.confirmActions}>
            {/* "Keep talking" first and focused: the question exists to catch a mistaken tap. */}
            <LoungeButton ref={keepTalkingRef} variant="ghostOnDark" onClick={onCancelEnd}>
              {copy.controls.keepTalking}
            </LoungeButton>
            <LoungeButton variant="danger" onClick={onEnd}>
              {copy.controls.endCall}
            </LoungeButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.controlsWrap}>
      <div className={styles.controls}>
        <LoungeIconButton
          label={isMuted ? copy.controls.unmute : copy.controls.mute}
          active={isMuted}
          onClick={() => void toggleMute()}
          disabled={!isLive}
          tone="onDark"
        >
          {isMuted ? <MicOffIcon /> : <MicIcon />}
        </LoungeIconButton>

        {/* Speaking over Dr. E interrupts him by itself; this is the same for people who would rather tap. */}
        <LoungeIconButton
          label={copy.controls.interrupt}
          onClick={interrupt}
          disabled={status !== "speaking"}
          tone="onDark"
        >
          <StopIcon />
        </LoungeIconButton>

        <LoungeIconButton
          label={areCaptionsOn ? copy.controls.captionsOff : copy.controls.captionsOn}
          active={areCaptionsOn}
          onClick={onToggleCaptions}
          tone="onDark"
        >
          <SubtitlesIcon />
        </LoungeIconButton>

        {/* Captions show the current phrase; this shows them all. */}
        <LoungeIconButton
          label={areMessagesOpen ? copy.controls.hideMessages : copy.controls.showMessages}
          active={areMessagesOpen}
          aria-expanded={areMessagesOpen}
          onClick={onToggleMessages}
          tone="onDark"
        >
          <ChatIcon />
        </LoungeIconButton>

        <span aria-hidden className={styles.divider} />

        <LoungeIconButton label={copy.controls.end} tone="danger" onClick={onRequestEnd}>
          <PhoneOffIcon />
        </LoungeIconButton>
      </div>
    </div>
  );
}
