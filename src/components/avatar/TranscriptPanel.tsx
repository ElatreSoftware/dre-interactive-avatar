"use client";

import { useCallCopy } from "./callCopy";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessageSender, useChatHistory, useSession, useTextChat, useVoiceChat } from "@/avatar";
import { IconButton } from "@/components/ui/IconButton";
import { SendIcon } from "@/components/ui/icons";
import { MessageBubble } from "./MessageBubble";

export interface TranscriptPanelProps {
  title?: string;
  allowTextInput?: boolean;
}

/**
 * The conversation, as its own region beside the avatar — with the composer at
 * its foot, where a message you type belongs, rather than in the call bar.
 */
export function TranscriptPanel({ title: titleProp, allowTextInput = true }: TranscriptPanelProps) {
  const copy = useCallCopy();
  const title = titleProp ?? copy.transcript.title;
  const allMessages = useChatHistory();
  const { status } = useSession();
  const { isAvatarTalking } = useVoiceChat();

  // The avatar's reply arrives as text before it is said. Held back until the voice starts, so the transcript never
  // runs ahead of what the avatar is saying. Set while rendering (React's "adjust state when a prop changes").
  const last = allMessages.at(-1);
  const [spokenId, setSpokenId] = useState<string | null>(null);
  if (last?.sender === MessageSender.AVATAR && isAvatarTalking && spokenId !== last.id) setSpokenId(last.id);
  const isUnsaid =
    last?.sender === MessageSender.AVATAR && last.id !== spokenId && !last.wasInterrupted && status !== "ended";
  const messages = isUnsaid ? allMessages.slice(0, -1) : allMessages;
  const { sendMessage, notifyUserActivity } = useTextChat();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const isLive = status === "listening" || status === "speaking";

  useEffect(() => {
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // Only the list scrolls. scrollIntoView would also scroll every clipped box around it, the call panel
    // included, pushing the video up and leaving an empty strip under the message box.
    const list = listRef.current;
    list?.scrollTo?.({ top: list.scrollHeight, behavior: prefersReduced ? "auto" : "smooth" });
  }, [messages]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendMessage(draft);
    setDraft("");
  }

  return (
    <section aria-label={title} className="flex min-h-0 flex-1 flex-col bg-brand-50/70">
      <h3 className="shrink-0 border-b border-brand-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-brand-400">
        {title}
      </h3>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="pt-8 text-center text-sm text-brand-400">
            {copy.transcript.emptyLine1}
            <br />
            {copy.transcript.emptyLine2}
          </p>
        ) : (
          <ul aria-label={copy.transcript.list} className="flex flex-col gap-3">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </ul>
        )}
      </div>

      {allowTextInput ? (
        <form
          onSubmit={handleSubmit}
          className="flex shrink-0 items-center gap-2 border-t border-brand-100 bg-surface px-3 py-3"
        >
          <label className="sr-only" htmlFor="avatar-message">
            {copy.transcript.typeLabel}
          </label>
          <input
            id="avatar-message"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              // Keeps the agent from talking over someone mid-sentence.
              notifyUserActivity();
            }}
            placeholder={copy.transcript.placeholder}
            autoComplete="off"
            disabled={!isLive}
            className="min-w-0 flex-1 rounded-full bg-brand-50 px-4 py-2.5 text-sm text-brand-950 ring-1 ring-brand-200 placeholder:text-brand-400 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50"
          />
          <IconButton label={copy.transcript.send} type="submit" disabled={!isLive || !draft.trim()}>
            <SendIcon />
          </IconButton>
        </form>
      ) : null}
    </section>
  );
}
