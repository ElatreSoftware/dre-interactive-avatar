"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AvatarProvider, useAvatarContext } from "@/avatar";
import type { MicrophonePermission } from "@/avatar";
import { InteractiveAvatar, type AvatarControl } from "@/components/avatar";
import { useHostBridge } from "@/embed/useHostBridge";
import { withPageContext } from "@/embed/pageVariables";
import { askDrEIntro, DR_E_POSTER, SDB_THEME } from "@/embed/askDrEIntro";
import type { PageContext } from "@/embed/protocol";
import { FootprintRecorder, useFootprints } from "@/telemetry";
import { clinicianCopy, LoungeCopyProvider } from "@/components/lounge/copy";
import { callCopyFor, CallCopyProvider } from "@/components/avatar/callCopy";

export interface EmbedWidgetProps {
  embedKey: string;
  grant: string;
  avatarId: string;
  /** The origin that framed us, as the server resolved it. */
  parentOrigin: string;
  dynamicVariables?: Record<string, string>;
  name: string;
  recordFootprints?: boolean;
}

/**
 * How long to wait for the host's `hello` before describing the embed.
 *
 * The handshake is a single message hop and normally lands in the same tick,
 * but it is not guaranteed to, and `widget_loaded` carries the embedder's user
 * id and the host's viewport. This delays that one event only — the collector
 * itself runs from mount, so a visitor who clicks inside the first 300ms is
 * still recorded.
 */
const IDENTITY_GRACE_MS = 300;

function newSessionKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}

/**
 * Tells a live call when the visitor moves to another page of the host's site,
 * without asking anything (an ElevenLabs contextual update).
 */
function PageContextUpdates({ context }: { context: PageContext }) {
  const { sessionRef, status } = useAvatarContext();
  const isLive = status === "listening" || status === "speaking";
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!isLive || !context.pagePath) return;
    const text = `The user is now on the page "${context.pageTitle ?? context.pagePath}" (${context.pagePath}).`;
    if (said.current === null) {
      // The session started with this page in its variables; only later moves are news.
      said.current = text;
      return;
    }
    if (said.current === text) return;
    said.current = text;
    try {
      sessionRef.current?.sendContextualUpdate(text);
    } catch (error) {
      console.warn("[embed] contextual update failed", error);
    }
  }, [context, isLive, sessionRef]);
  useEffect(() => {
    if (!isLive) said.current = null;
  }, [isLive]);
  return null;
}

/**
 * Client half of the embed document: the widget, the bridge that tells the
 * host page how much room it needs, and the footprint collector.
 *
 * A host that says where the visitor is (`DreWidget.setContext`) has that page
 * in the agent's variables (withPageContext), and the agent may open its pages
 * through the `navigate_to` client tool, which the host answers
 * (`DreWidget.onNavigate`).
 */
export function EmbedWidget({
  embedKey,
  grant,
  avatarId,
  parentOrigin,
  dynamicVariables,
  name,
  recordFootprints = true,
}: EmbedWidgetProps) {
  const control = useRef<AvatarControl>(null);
  const [pageContext, setPageContext] = useState<PageContext>({});
  const handlers = useMemo(
    () => ({
      onOpenRequest: () => control.current?.open(),
      onCloseRequest: () => control.current?.close(),
      onContext: (context: PageContext) => setPageContext(context),
    }),
    [],
  );
  const { reportLayout, reportDrag, reportOpen, userId, hostViewport, requestNavigate } = useHostBridge(
    parentOrigin,
    handlers,
  );

  const variables = useMemo(
    () => withPageContext(dynamicVariables, pageContext),
    [dynamicVariables, pageContext],
  );
  const intro = useMemo(() => askDrEIntro(variables), [variables]);
  const clientTools = useMemo(
    () => ({
      navigate_to: async (parameters: Record<string, unknown>) => {
        const path = typeof parameters.path === "string" ? parameters.path.trim() : "";
        if (!/^\/[^\s]*$/.test(path))
          return Promise.reject(new Error(`Not a page address: ${path}`));
        const section = typeof parameters.section === "string" ? parameters.section.trim().slice(0, 200) : "";
        const answer = await requestNavigate(path, section || undefined);
        if (!answer.ok) throw new Error(answer.result);
        return answer.result;
      },
    }),
    [requestNavigate],
  );

  const [sessionKey] = useState(newSessionKey);

  // The grace period is the only thing that needs state; knowing the user id
  // already settles the question, so that half is derived rather than stored.
  const [graceElapsed, setGraceElapsed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGraceElapsed(true), IDENTITY_GRACE_MS);
    return () => clearTimeout(timer);
  }, []);
  const identitySettled = graceElapsed || userId !== null;

  const footprints = useFootprints({
    sessionKey,
    grant,
    userId,
    viewport: hostViewport,
    enabled: recordFootprints,
    identitySettled,
  });

  const handleOpenChange = useCallback(
    (isOpen: boolean) => {
      reportOpen(isOpen);
      footprints.track({ type: isOpen ? "widget_opened" : "widget_closed" });
    },
    [footprints, reportOpen],
  );

  const handlePermission = useCallback(
    (permission: MicrophonePermission) => {
      footprints.track(
        permission === "granted"
          ? { type: "mic_granted" }
          : { type: "mic_refused", reason: permission },
      );
    },
    [footprints],
  );

  return (
    <AvatarProvider
      config={{
        avatarId,
        embedKey,
        grant,
        dynamicVariables: variables,
        clientTools,
        greetingPrompt: variables?.lang === "fr" ? "Bonjour" : "Hello",
      }}
      onEvent={footprints.onEvent}
    >
      <PageContextUpdates context={pageContext} />
      <FootprintRecorder onMessages={footprints.onMessages} />
      <LoungeCopyProvider copy={clinicianCopy(variables?.lang)}>
      <CallCopyProvider copy={callCopyFor(variables?.lang)}>
      <div style={intro ? SDB_THEME : undefined} className="contents">
        <InteractiveAvatar
          title={intro?.title ?? name}
          intro={intro ?? undefined}
          poster={intro ? DR_E_POSTER : undefined}
          onLayoutChange={reportLayout}
          onDrag={reportDrag}
          defaultTranscriptOpen={Boolean(intro)}
          onOpenChange={handleOpenChange}
          onPermission={handlePermission}
          controlRef={control}
        />
      </div>
      </CallCopyProvider>
      </LoungeCopyProvider>
    </AvatarProvider>
  );
}
