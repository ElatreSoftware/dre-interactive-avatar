"use client";

import { useEffect, useMemo, useState } from "react";
import { widgetMessage } from "@/embed/protocol";
import { AvatarProvider, useSession, type AvatarConfig } from "@/avatar";
import { LoungeCallStage } from "@/components/lounge/LoungeCallStage";
import { LoungeRest } from "@/components/lounge/LoungeRest";
import { LoungeCopyProvider, loungeCopy, speakerName, useLoungeCopy } from "@/components/lounge/copy";
import { holdCallLine } from "@/avatar/oneCall";

export interface LoungeAppProps {
  embedKey: string;
  grant: string;
  avatarId: string;
  /** The origin that framed us, as the server resolved it. */
  parentOrigin: string;
  dynamicVariables?: Record<string, string>;
  /** The customer's name for this key. */
  name: string;
}

/**
 * Client half of the lounge: the session provider, configured with the key
 * and its grant, around the landing or the call.
 */
export function LoungeApp({ embedKey, grant, avatarId, parentOrigin, dynamicVariables }: LoungeAppProps) {
  // Stable across renders: the provider reads it when a session starts.
  const config = useMemo<AvatarConfig>(
    () => ({ avatarId, embedKey, grant, dynamicVariables, greetingPrompt: dynamicVariables?.lang === "fr" ? "Bonjour" : "Hello" }),
    [avatarId, embedKey, grant, dynamicVariables],
  );

  // Patients or clinicians, and the language (copy.tsx).
  const copy = useMemo(() => loungeCopy(dynamicVariables, dynamicVariables?.lang), [dynamicVariables]);

  return (
    <AvatarProvider config={config}>
      <LoungeCopyProvider copy={copy}>
        <Lounge parentOrigin={parentOrigin} />
      </LoungeCopyProvider>
    </AvatarProvider>
  );
}

/**
 * The landing, or the call. The call screen stays up from "Start talking"
 * until it is closed — not just while a session is live — so "Connecting",
 * "Call ended" and any error are seen where they happen, with "Talk again"
 * and "Try again" beside them.
 */
function Lounge({ parentOrigin }: { parentOrigin: string }) {
  const { error, startSession, stopSession, isActive } = useSession();
  // While a call is going, other tabs of the site see it (oneCall) and do not start a second one.
  useEffect(() => {
    if (!isActive) return;
    return holdCallLine();
  }, [isActive]);
  // Who the visitor is talking to. The key's own name is the customer's, not his.
  const speaker = speakerName(useLoungeCopy());
  const [isInCall, setIsInCall] = useState(false);
  const [hasTalked, setHasTalked] = useState(false);

  // The framing page hears when the call screen opens and closes ("opened" / "closed", the embed protocol), so it can
  // give the call the whole window (the SDB Library does). Sent only to the origin the server resolved.
  useEffect(() => {
    if (window.parent === window || !parentOrigin) return;
    window.parent.postMessage(widgetMessage(isInCall ? "opened" : "closed"), parentOrigin);
  }, [isInCall, parentOrigin]);

  if (!isInCall) {
    return (
      <LoungeRest
        onStart={async () => {
          setHasTalked(true);
          setIsInCall(true);
          await startSession();
        }}
        error={error?.message ?? null}
        hasTalked={hasTalked}
      />
    );
  }

  return (
    <LoungeCallStage
      title={speaker}
      onClose={() => {
        // Always, not only while live: a call the avatar or server ended is still held by the session layer, and
        // "Start talking" on the landing would do nothing until it is let go of.
        void stopSession();
        setIsInCall(false);
      }}
    />
  );
}
