"use client";

import { useCallCopy } from "./callCopy";

import { useSession, useVoiceChat } from "@/avatar";
import { ExpandIcon, MicIcon, MicOffIcon, PhoneOffIcon } from "@/components/ui/icons";
import { AvatarVideo } from "./AvatarVideo";
import { usePointerDrag, type DragHandler } from "./usePointerDrag";

export interface AvatarMiniStageProps {
  title: string;
  poster?: string;
  loopVideo?: string;
  onRestore: () => void;
  onEnd: () => void;
  /** Dragging the player moves it (the embedder moves the frame). */
  onMove?: DragHandler;
}

/**
 * The call minimised: the avatar in a small player the visitor can drag
 * anywhere, with the microphone, a way back to the full panel and hang-up.
 * The call goes on underneath; nothing is restarted.
 */
export function AvatarMiniStage({ title, poster, loopVideo, onRestore, onEnd, onMove }: AvatarMiniStageProps) {
  const { status } = useSession();
  const { isMuted, toggleMute } = useVoiceChat();
  const copy = useCallCopy();
  const drag = usePointerDrag(onMove);
  const isLive = status === "listening" || status === "speaking";

  return (
    <div className="fixed inset-0 z-50 p-2">
      <div
        role="dialog"
        aria-label={title}
        {...drag}
        className="relative h-full w-full touch-none overflow-hidden rounded-3xl bg-brand-950 shadow-2xl ring-1 ring-brand-900/10 select-none data-[draggable=true]:cursor-grab data-[draggable=true]:active:cursor-grabbing"
        data-draggable={onMove ? "true" : undefined}
      >
        <AvatarVideo poster={poster} loopVideo={loopVideo} className="pointer-events-none h-full w-full" compact />

        <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-brand-950/70 px-2.5 py-1 text-[11px] font-medium text-white ring-1 ring-white/10 backdrop-blur-md">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {/* Just his name: the player is small. */}
          Dr. E
        </span>

        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-3">
          <button
            type="button"
            onClick={() => void toggleMute()}
            disabled={!isLive}
            aria-label={isMuted ? copy.mini.unmute : copy.mini.mute}
            aria-pressed={isMuted}
            title={isMuted ? copy.mini.unmuteShort : copy.mini.muteShort}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-950/70 text-white ring-1 ring-white/15 backdrop-blur-md hover:bg-brand-950/90 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50"
          >
            {isMuted ? <MicOffIcon /> : <MicIcon />}
          </button>
          <button
            type="button"
            onClick={onRestore}
            aria-label={copy.mini.expand}
            title={copy.mini.expandShort}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand-950 shadow-lg hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-white"
          >
            <ExpandIcon />
          </button>
          <button
            type="button"
            onClick={onEnd}
            aria-label={copy.mini.endCall}
            title={copy.mini.endCall}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-white shadow-lg hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-white"
          >
            <PhoneOffIcon />
          </button>
        </div>
      </div>
    </div>
  );
}
