"use client";

import clsx from "clsx";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useChatHistory, useSession, useTextChat } from "@/avatar";
import { SendIcon } from "@/components/ui/icons";
import { MessageBubble } from "./MessageBubble";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

/** The message box grows to about five lines, then scrolls. */
const COMPOSER_MAX_HEIGHT = 132;

/**
 * The whole conversation so far, with a box to type into. The subtitles over
 * the video only ever show the phrase being spoken, so this is where earlier
 * lines are read.
 *
 * Ported from dre-web-app's MessagesPanel without everything that needs a
 * signed-in clinic: no X-ray, report or activity cards in the thread, no "+"
 * to attach, and no "@" to mention a patient.
 */
export function LoungeMessagesPanel({ speakerName }: { speakerName: string }) {
  const copy = useLoungeCopy();
  const messages = useChatHistory();
  const { status } = useSession();
  const { sendMessage, notifyUserActivity } = useTextChat();
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();

  const isLive = status === "listening" || status === "speaking";
  const canSend = isLive && draft.trim().length > 0;

  // Keeps the newest message in view. The first time the list has room, it is put at its end at once, before it is
  // painted; after that, a message arriving glides in.
  const isAtEndOnce = useRef(false);
  useLayoutEffect(() => {
    const end = endRef.current;
    const list = end?.parentElement;
    if (!end || !list) return;
    if (list.clientHeight === 0) {
      isAtEndOnce.current = false;
      return;
    }
    if (!isAtEndOnce.current) {
      list.scrollTop = list.scrollHeight;
      isAtEndOnce.current = true;
      return;
    }
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // The list only: scrollIntoView, even with `nearest`, can also scroll the clipped call stage around it.
    list.scrollTo?.({ top: list.scrollHeight, behavior: prefersReduced ? "auto" : "smooth" });
  }, [messages]);

  // The drawer opening (or the frame resizing) gives the list its height: put it at its end then.
  useEffect(() => {
    const list = endRef.current?.parentElement;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (list.clientHeight === 0) {
        isAtEndOnce.current = false;
      } else if (!isAtEndOnce.current) {
        list.scrollTop = list.scrollHeight;
        isAtEndOnce.current = true;
      }
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // The box grows with the message, up to a few lines, then scrolls; it shrinks back once the message is sent.
  useEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, COMPOSER_MAX_HEIGHT)}px`;
  }, [draft]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter starts a new line. Not while a word is still being composed (IME).
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    sendMessage(draft);
    setDraft("");
  }

  return (
    <section aria-label={copy.messages.title} className={styles.messagesPanel}>
      <div className={styles.messagesBody}>
        {messages.length === 0 ? (
          <p className={styles.messagesEmpty}>{copy.messages.empty}</p>
        ) : (
          <ul aria-label={copy.messages.conversation} className={styles.messages}>
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} speakerName={speakerName} />
            ))}
          </ul>
        )}
        <div ref={endRef} className={styles.messagesEnd} />
      </div>

      <form onSubmit={handleSubmit} className={styles.composer}>
        {/* One box: the words on top, growing with what is typed, and the send button inside it at the foot.
            Clicking anywhere in the box starts typing. */}
        <div
          className={clsx(styles.composerBox, !isLive && styles.composerBoxDisabled)}
          onClick={(event) => {
            if (event.target === event.currentTarget) inputRef.current?.focus();
          }}
        >
          <label className={styles.srOnly} htmlFor={inputId}>
            {copy.messages.typeLabel}
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            value={draft}
            rows={1}
            onKeyDown={handleKeyDown}
            onChange={(event) => {
              setDraft(event.target.value);
              // Keeps Dr. E from talking over someone mid-sentence.
              notifyUserActivity();
            }}
            placeholder={isLive ? copy.messages.placeholder(speakerName) : copy.messages.waiting}
            autoComplete="off"
            disabled={!isLive}
            className={styles.composerInput}
          />
          <div className={styles.composerFoot}>
            <span className={styles.composerHint}>{copy.messages.enterHint}</span>
            <button type="submit" aria-label={copy.messages.send} disabled={!canSend} className={styles.composerSend}>
              <SendIcon />
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
