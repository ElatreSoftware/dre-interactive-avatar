"use client";

import { useCallback, useState, type ReactNode } from "react";
import { requestMicrophoneAccess, type MicrophonePermission } from "@/avatar/microphone";
import { Spinner } from "@/components/ui/Spinner";
import { useLoungeCopy } from "./copy";
import type { SnippetIcon } from "./snippets";
import styles from "./LoungeRest.module.css";
import { isCallLiveElsewhere } from "@/avatar/oneCall";

/** Dr. E's portrait: what shows until the video below has loaded. */
const PORTRAIT = "/images/dr-e-portrait.png";
/** The same pose, moving: a short clip played on a loop in the portrait's place. */
const PORTRAIT_VIDEO = "https://d3goxngvhjobay.cloudfront.net/common/IMG_2675.mp4";

/** The heading comes a word at a time (copy.tsx); the name is in the accent colour. */
const WORD_STAGGER_MS = 200;

/** Icon outlines for the example cards, drawn in the card's own colour. */
const SNIPPET_ICON: Record<SnippetIcon, ReactNode> = {
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />,
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
  care: <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />,
  recall: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
};

export interface LoungeRestProps {
  /** Starts the call. Called only once the microphone is granted. */
  onStart: () => Promise<void>;
  /** Every permission answer, for footprints. */
  onPermission?: (permission: MicrophonePermission) => void;
  /** Why the last call failed, as the session layer worded it for the visitor. */
  error: string | null;
  /** A call has happened here before, so the button says "Talk again". */
  hasTalked: boolean;
}

/**
 * The lounge at rest: the Talk to Dr. E design. On the left the name, what
 * the page is for and a slow scroll of example questions; on the right his
 * portrait, with the one way in as a pill of liquid glass at its foot.
 *
 * Permission is settled before the call starts, so nobody watches a call spin
 * up only to die on a prompt.
 */
export function LoungeRest({ onStart, onPermission, error, hasTalked }: LoungeRestProps) {
  const copy = useLoungeCopy();
  const [isRequesting, setIsRequesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const start = useCallback(async () => {
    setNotice(null);
    if (isCallLiveElsewhere()) {
      setNotice(copy.busy);
      return;
    }
    setIsRequesting(true);
    try {
      const permission = await requestMicrophoneAccess();
      onPermission?.(permission);
      if (permission !== "granted") {
        setNotice(copy.permission[permission]);
        return;
      }
      await onStart();
    } finally {
      setIsRequesting(false);
    }
  }, [onStart, onPermission, copy]);

  // A fresh notice (from this click) is more relevant than an old call's error.
  const problem = notice ?? error;

  return (
    <main className={styles.rest} lang={copy.lang} data-theme={copy.theme}>
      <div className={styles.inner}>
        <div className={styles.intro}>
          <div className={styles.heading}>
            {/* Each word is its own piece so the name arrives a word at a time. */}
            <h1 aria-label={copy.heading.map(({ word }) => word).join(" ")}>
              {copy.heading.map(({ word, isName }, index) => (
                <span
                  key={word}
                  aria-hidden
                  className={isName ? styles.wordName : styles.word}
                  style={{ animationDelay: `${index * WORD_STAGGER_MS}ms` }}
                >
                  {word}
                </span>
              ))}
            </h1>
            {copy.credit ? (
              <a className={styles.credit} href={copy.credit.href} target="_blank" rel="noopener noreferrer">
                <small>{copy.credit.label}</small>
                <span>{copy.credit.name}</span>
              </a>
            ) : null}
            <p>{copy.lede}</p>
          </div>

          <div className={styles.snippets}>
            <p className={styles.snippetsLabel}>
              <span aria-hidden className={styles.pulse} />
              {copy.snippetsLabel}
            </p>
            {/* The list runs twice, one copy after the other, so the scroll loops without a jump. The second copy
                is for the eye only. */}
            <div className={styles.ticker}>
              <div className={styles.tickerTrack}>
                {[false, true].map((isCopy) => (
                  <ul key={String(isCopy)} aria-hidden={isCopy || undefined} className={styles.tickerGroup}>
                    {copy.snippets.map((snippet) => (
                      <li key={snippet.said} className={styles.snippet} data-tone={snippet.tone}>
                        <p className={styles.said}>{copy.lang === "fr" ? `« ${snippet.said} »` : `“${snippet.said}”`}</p>
                        <div className={styles.done}>
                          <span aria-hidden className={styles.doneIcon}>
                            <svg
                              width="18"
                              height="18"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              {SNIPPET_ICON[snippet.icon]}
                            </svg>
                          </span>
                          <div className={styles.doneText}>
                            <div className={styles.doneMeta}>
                              <span className={styles.doneTag}>{snippet.tag}</span>
                              <span>{snippet.meta}</span>
                            </div>
                            <b>{snippet.result}</b>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.side}>
          <div className={styles.portrait}>
            {/* Dr. E on a loop, silent: the picture is alive before the call is. The still portrait shows until
                the video has loaded. */}
            <video
              className={styles.portraitVideo}
              src={PORTRAIT_VIDEO}
              poster={PORTRAIT}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              aria-label={copy.stage.live.split(",")[0]}
              disablePictureInPicture
            />
            <div aria-hidden className={styles.shade} />
            <button type="button" className={styles.talk} onClick={() => void start()} disabled={isRequesting}>
              <span aria-hidden className={styles.talkIcon}>
                {isRequesting ? (
                  <Spinner />
                ) : (
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2.5" y="6" width="13" height="12" rx="3.5" />
                    <path d="M15.5 10.5l6-3.5v10l-6-3.5" />
                  </svg>
                )}
              </span>
              <span className={styles.talkLabel}>{hasTalked || error ? copy.again : copy.start}</span>
            </button>
            {copy.credit ? (
              <p className={styles.talkCredit}>
                {copy.credit.label} {copy.credit.name}
              </p>
            ) : null}
          </div>
          {problem ? (
            <p role="alert" className={styles.problem}>
              {problem}
            </p>
          ) : (
            <p className={styles.hint}>{copy.hint}</p>
          )}
        </div>
      </div>
    </main>
  );
}
