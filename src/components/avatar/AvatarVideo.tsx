"use client";

import { useCallCopy } from "./callCopy";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import { useSession } from "@/avatar";
import { Spinner } from "@/components/ui/Spinner";

export interface AvatarVideoProps {
  className?: string;
  poster?: string;
  /** A looping film of the avatar, played until the stream is ready, so the picture never goes blank. */
  loopVideo?: string;
  /** A small player (the minimised call): the status sits lower and smaller. */
  compact?: boolean;
  /** Told the stream's media element, for whatever follows its sound (the live captions). */
  onElement?: (element: HTMLVideoElement | null) => void;
}

/**
 * The avatar stream. `object-cover` fills the stage — the Avatar feed is
 * framed as a portrait, so cropping the edges reads far better than
 * letterboxing a person inside navy bars.
 *
 * On sharpness: the SDK connects with LiveKit adaptive streaming on, which
 * chooses a simulcast layer from the *rendered size* of this element. So the
 * levers that matter are giving it as many CSS pixels as the design allows
 * (see the expanded size in `public/embed.js`) and never handing the
 * compositor a reason to rasterise it at a lower resolution — no blur, no
 * filter and no scaling transform on this element or its ancestors while the
 * call is running.
 */
export function AvatarVideo({ className, poster, loopVideo, compact = false, onElement }: AvatarVideoProps) {
  const { attachElement, status, isStreamReady } = useSession();
  const copy = useCallCopy();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    return attachElement(element);
  }, [attachElement]);

  useEffect(() => {
    onElement?.(videoRef.current);
    return () => onElement?.(null);
  }, [onElement]);

  return (
    <div className={clsx("relative isolate overflow-hidden bg-brand-950", className)}>
      <video
        ref={videoRef}
        poster={poster}
        autoPlay
        playsInline
        data-testid="avatar-video"
        data-status={status}
        aria-label="AI avatar video"
        className={clsx(
          "h-full w-full object-cover object-top transition-opacity duration-200 motion-reduce:transition-none",
          isStreamReady ? "opacity-100" : "opacity-0",
        )}
      />

      {!isStreamReady && loopVideo ? (
        <>
          <video
            className="absolute inset-0 h-full w-full object-cover object-top"
            src={loopVideo}
            poster={poster}
            autoPlay
            loop
            muted
            playsInline
            aria-hidden="true"
            data-testid="avatar-loop"
          />
          <div className={clsx("absolute inset-x-0 z-10 flex justify-center", compact ? "bottom-16" : "bottom-28")}>
            <p
              className={clsx(
                "inline-flex items-center gap-2 rounded-full bg-brand-950/70 font-medium text-white ring-1 ring-white/10 backdrop-blur-md",
                compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm",
              )}
            >
              {status === "connecting" ? <Spinner className="h-4 w-4" /> : null}
              {status === "connecting"
                ? copy.video.connecting
                : status === "ended"
                  ? copy.video.ended
                  : status === "error"
                    ? copy.video.failed
                    : copy.video.ready}
            </p>
          </div>
        </>
      ) : !isStreamReady ? (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-4 text-center">
            {status === "connecting" ? <Spinner className="h-7 w-7 text-white/70" /> : null}
            <p className="text-sm font-medium text-white/70">
              {status === "connecting"
                ? copy.video.connecting
                : status === "ended"
                  ? copy.video.ended
                  : status === "error"
                    ? copy.video.failed
                    : copy.video.ready}
            </p>
          </div>
        </div>
      ) : null}

      {/* Keeps the floating control pill legible over a bright video. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-brand-950/70 to-transparent"
      />
    </div>
  );
}
