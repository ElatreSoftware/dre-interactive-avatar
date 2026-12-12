"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { ChatIcon, CloseIcon, SendIcon } from "@/components/ui/icons";

/** What the screen before a call says. Every string is the embedder's, so it can be in the page's language. */
export interface AvatarIntroContent {
  /** A looping film of the avatar, shown until the call starts. */
  video: string;
  heading: string;
  /** Picking one starts the call with it as the user's first words. */
  questions: readonly string[];
  questionsLabel: string;
  placeholder: string;
  sendLabel: string;
  closeLabel: string;
}

export interface AvatarIntroProps {
  title: string;
  content: AvatarIntroContent;
  poster?: string;
  /** Called with the first message: a picked question or the visitor's own. */
  onStart: (firstMessage: string) => void;
  onClose: () => void;
  isBusy?: boolean;
  notice?: string | null;
  /** Closing: plays the exit animation. */
  isLeaving?: boolean;
}

/**
 * Before the call: the avatar on a loop, a few questions to start with and a
 * box to write one's own. Whichever the visitor picks connects the call, so
 * nobody is billed for a session they only looked at.
 */
export function AvatarIntro({
  title,
  content,
  poster,
  onStart,
  onClose,
  isBusy = false,
  notice,
  isLeaving = false,
}: AvatarIntroProps) {
  const [text, setText] = useState("");
  const [isVideoReady, setIsVideoReady] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (message && !isBusy) onStart(message);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-label={title}
        aria-busy={isBusy || undefined}
        className={`relative flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-brand-950 shadow-2xl ring-1 ring-brand-900/10 ${isLeaving ? "animate-stage-out" : "animate-stage-in"} focus-visible:outline-2 focus-visible:outline-brand-500`}
      >
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={content.video}
          poster={poster}
          autoPlay
          loop
          muted
          playsInline
          aria-hidden="true"
          onLoadedData={() => setIsVideoReady(true)}
        />
        {/* Until the video has a frame: the panel's navy, shimmering, in place of a blank. */}
        <div
          aria-hidden="true"
          data-testid="intro-loading"
          className={`shimmer pointer-events-none absolute inset-0 transition-opacity duration-500 ${isVideoReady ? "opacity-0" : "opacity-100"}`}
        />

        <div className="relative flex items-start justify-between gap-3 p-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-950/70 px-3 py-2 text-xs font-medium text-white ring-1 ring-white/10 backdrop-blur-md">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.25)]" />
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={content.closeLabel}
            title={content.closeLabel}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-950/70 text-white ring-1 ring-white/10 backdrop-blur-md hover:bg-brand-950/90 focus-visible:outline-2 focus-visible:outline-white"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="relative mt-auto flex flex-col bg-gradient-to-t from-brand-950/95 via-brand-950/85 to-transparent px-6 pb-6 pt-20">
          <h2 className="text-2xl font-semibold leading-snug text-white [font-family:var(--font-heading,inherit)]">
            {content.heading}
          </h2>

          <p className="mt-5 text-xs font-medium uppercase tracking-wider text-white/70">
            {content.questionsLabel}
          </p>
          <ul className="mt-3 flex flex-col gap-3">
            {content.questions.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onStart(question)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-white/12 px-4 py-3.5 text-left text-sm leading-snug text-white ring-1 ring-white/20 backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-60"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 [&>svg]:h-4 [&>svg]:w-4"
                  >
                    <ChatIcon />
                  </span>
                  <span>{question}</span>
                </button>
              </li>
            ))}
          </ul>

          {notice ? (
            <p
              role="alert"
              className="mt-4 rounded-2xl bg-white px-3 py-2 text-xs font-medium text-brand-800"
            >
              {notice}
            </p>
          ) : null}

          <form
            onSubmit={submit}
            className="mt-5 flex min-w-0 items-center gap-2 rounded-full bg-white py-1.5 pl-3 pr-1.5 shadow-lg"
          >
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={content.placeholder}
              aria-label={content.placeholder}
              maxLength={500}
              disabled={isBusy}
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-brand-950 placeholder:text-brand-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label={content.sendLabel}
              title={content.sendLabel}
              disabled={isBusy || !text.trim()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-50"
            >
              {isBusy ? <Spinner className="h-4 w-4" /> : <SendIcon />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
