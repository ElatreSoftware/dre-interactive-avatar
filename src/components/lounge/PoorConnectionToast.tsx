"use client";

import { useState } from "react";
import { useSession } from "@/avatar";
import { CloseIcon } from "@/components/ui/icons";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

/**
 * Says so when the connection turns poor: a small notice at the top of the
 * video, which can be closed. It goes away by itself when the connection
 * recovers, and comes back if it turns poor again.
 */
export function PoorConnectionToast() {
  const copy = useLoungeCopy();
  const { connectionQuality, status } = useSession();
  const isPoor = connectionQuality === "bad" && (status === "listening" || status === "speaking");
  const [isDismissed, setIsDismissed] = useState(false);

  // A closed notice stays closed for this bad spell only. Reset while rendering, when the spell ends, rather than in
  // an effect: React's "adjust state when a prop changes" pattern, with no extra render of a stale notice.
  const [wasPoor, setWasPoor] = useState(isPoor);
  if (wasPoor !== isPoor) {
    setWasPoor(isPoor);
    if (!isPoor) setIsDismissed(false);
  }

  if (!isPoor || isDismissed) return null;
  return (
    <div role="status" className={styles.connectionToast}>
      <span aria-hidden className={styles.connectionToastDot} />
      <span>{copy.poorConnection}</span>
      <button
        type="button"
        aria-label={copy.close}
        className={styles.connectionToastClose}
        onClick={() => setIsDismissed(true)}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
