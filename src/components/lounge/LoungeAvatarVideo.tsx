"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/avatar";
import { Spinner } from "@/components/ui/Spinner";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

/** Dr. E on a silent loop: what fills the stage until the live picture is there. The still stands in for its first frame. */
const BACKDROP_VIDEO = "https://d3goxngvhjobay.cloudfront.net/common/IMG_2675.mp4";
const BACKDROP_STILL = "/images/dr-e-portrait.png";
/** A little longer than the live picture's fade-in, so nothing shows between the two. */
const BACKDROP_LINGER_MS = 320;

const PICTURE_EVENTS = ["playing", "loadeddata", "resize", "emptied", "ended"] as const;

/**
 * The avatar stream, in his own upright frame. Ported from dre-web-app's
 * AvatarVideo (this repo's `components/avatar/AvatarVideo` is the bubble
 * embed's): his clip plays on the studio wall while the call connects, so the
 * stage is never a dark screen, then the live picture fades in over it.
 *
 * On sharpness: the SDK connects with LiveKit adaptive streaming on, which
 * chooses a simulcast layer from the *rendered size* of this element. So no
 * blur, filter or scaling transform on it or its ancestors while a call runs.
 */
export function LoungeAvatarVideo({ onElement }: { onElement?: (element: HTMLVideoElement | null) => void }) {
  const copy = useLoungeCopy();
  const { attachElement, status, isStreamReady } = useSession();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    return attachElement(element);
  }, [attachElement]);

  // The stream is announced a moment before its first frame is drawn, so the stage waits for the picture itself.
  const [hasPicture, setHasPicture] = useState(false);
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const check = () => setHasPicture(element.videoWidth > 0 && element.readyState >= 2 && !element.ended);
    PICTURE_EVENTS.forEach((name) => element.addEventListener(name, check));
    return () => PICTURE_EVENTS.forEach((name) => element.removeEventListener(name, check));
  }, []);
  const isShowing = isStreamReady && hasPicture;
  // Still on the way: either not connected yet, or connected with the first frame yet to arrive.
  const isArriving = status === "connecting" || (isStreamReady && !hasPicture);

  // The clip stays under the live picture while that fades in, then goes: two videos are not kept playing. It comes
  // back the moment the picture does not (reset while rendering, not in an effect).
  const [hasLingered, setHasLingered] = useState(false);
  const [wasShowing, setWasShowing] = useState(isShowing);
  if (wasShowing !== isShowing) {
    setWasShowing(isShowing);
    if (!isShowing) setHasLingered(false);
  }
  useEffect(() => {
    if (!isShowing) return;
    const timer = setTimeout(() => setHasLingered(true), BACKDROP_LINGER_MS);
    return () => clearTimeout(timer);
  }, [isShowing]);
  const isBackdropUp = !isShowing || !hasLingered;

  // Lets the captions listen to the same element's audio.
  useEffect(() => {
    onElement?.(videoRef.current);
    return () => onElement?.(null);
  }, [onElement]);

  return (
    <div className={styles.video}>
      {isBackdropUp ? <div aria-hidden className={styles.videoBackdropFill} /> : null}
      {isBackdropUp ? (
        <video
          aria-hidden
          tabIndex={-1}
          className={styles.videoBackdrop}
          src={BACKDROP_VIDEO}
          poster={BACKDROP_STILL}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
        />
      ) : null}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        data-testid="avatar-video"
        data-status={status}
        aria-label={copy.stage.live}
        className={clsx(styles.videoEl, isShowing && styles.videoReady)}
      />

      {!isShowing ? (
        <div className={styles.videoOverlay}>
          <div className={styles.videoOverlayInner}>
            {isArriving ? <Spinner /> : null}
            <p>
              {isArriving
                ? copy.stage.connecting
                : status === "ended"
                  ? copy.stage.ended
                  : status === "error"
                    ? copy.stage.failed
                    : copy.stage.ready}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
