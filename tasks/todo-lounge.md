# Tasks: `lounge`

Plan: [plan-lounge.md](plan-lounge.md) · Spec: [SPEC-lounge.md](../SPEC-lounge.md)

Web-app source paths below are relative to
`dre-web-app/src/components/assistant/VideoAvatarWidget/` (`WA/`).

- [x] **L1: Extract `resolveEmbed()` (no behaviour change)**
  - Acceptance: `src/embed/resolveEmbed.ts` exports an async function taking
    `{ embedKey, claimedOrigin, headers }` and returning
    `{ record, parentOrigin, grant } | null` — the exact steps now inline in
    `/embed/[embedKey]/page.tsx` (key lookup, `mayBeFramed`, origin resolve,
    allowlist with the same warning log, `signGrant`). The embed page calls it
    and `notFound()`s on `null`.
  - Verify: `npm test` (all existing `tests/embed/*` green, untouched);
    new `tests/embed/resolveEmbed.test.ts` covering unknown key, expired key,
    `Sec-Fetch-Dest: document`, disallowed origin, `?o=` vs `Referer`, allowed → grant
  - Files: `src/embed/resolveEmbed.ts`, `src/app/embed/[embedKey]/page.tsx`, `tests/embed/resolveEmbed.test.ts`

- [x] **L2: Proxy covers `/lounge`**
  - Acceptance: matcher includes `/lounge/:path*`; `/lounge/<key>` gets the
    same `frame-ancestors` as `/embed/<key>`; unknown key → `'none'`; `/` still 401.
  - Verify: `npm test tests/embed/proxy.test.ts` with new lounge cases
  - Files: `src/proxy.ts`, `tests/embed/proxy.test.ts`

- [x] **L3: `/lounge/[embedKey]` route skeleton**
  - Acceptance: `page.tsx` uses `resolveEmbed`, `notFound()` on null, renders
    `LoungeApp` (placeholder body for now) inside `AvatarProvider` configured
    with key's `avatarId`, `grant`, `dynamicVariables`, `greetingPrompt: "Hello"`.
    `layout.tsx` sets `robots: noindex` and an opaque full-height DRE
    background (`[data-lounge-root]`), not the transparent embed root.
  - Verify: `npm run typecheck`; `npm run dev`, then open the sandbox page
    framing `/lounge/<key>` → placeholder; open `/lounge/<key>` in the address bar → 404
  - Files: `src/app/lounge/[embedKey]/page.tsx`, `src/app/lounge/[embedKey]/layout.tsx`, `src/app/lounge/[embedKey]/LoungeApp.tsx`, `src/app/globals.css`

  **Checkpoint A** — plumbing proven before any UI work.

- [x] **L4: DRE theme + assets**
  - Acceptance: `lounge.module.css` holds the rest-view styles from
    `WA/page/TalkToDrEPage.module.scss` and the stage/controls/drawer/captions
    styles from `WA/VideoAvatarWidget.module.scss` that L5–L8 use, as plain CSS
    with custom properties (`--lounge-ink: #16223a`, `--lounge-body: #4a566e`,
    `--lounge-accent: #3182ce`). Inter loaded via `next/font` on the lounge
    layout only. `public/images/dr-e-portrait.png` copied from the web app.
    Animations wrapped in `prefers-reduced-motion: no-preference`.
  - Verify: `npm run build` (CSS compiles); class names referenced in L5–L8 all exist (checked in L5/L8 tests)
  - Files: `src/components/lounge/LoungeRest.module.css`, `src/app/lounge/[embedKey]/layout.tsx`, `public/images/dr-e-portrait.png`
  - Note: styles are split per component (`LoungeRest.module.css` here, the stage's own file in L8) instead of one `lounge.module.css`.

- [x] **L5: `LoungeRest` landing**
  - Acceptance: ports `WA/page/TalkToDrEPage.tsx` at-rest branch: word-by-word
    "Talk to Dr. E" heading (`aria-label` on the `h1`), new subtitle, ticker
    from `snippets.ts` (patient-facing, no X-ray item, list rendered twice,
    second copy `aria-hidden`), looping muted portrait video with poster,
    liquid-glass Start talking / Talk again button with spinner, mic notices
    for `denied | unavailable | blocked_by_embedder`, hint line otherwise.
    Takes `onStart` and `problem` props; holds no session logic itself beyond
    `requestMicrophoneAccess`.
  - Verify: `npm test tests/lounge/LoungeRest.test.tsx` — renders heading/ticker/button;
    each permission result shows its notice and does not call `startSession`;
    no text or label matches `/x-?ray|analy[sz]e|upload|attach|report|tasks/i`
  - Files: `src/components/lounge/LoungeRest.tsx`, `src/components/lounge/snippets.ts`, `tests/lounge/LoungeRest.test.tsx`

- [x] **L6: Call primitives (captions, timer, poor connection)**
  - Acceptance: `LiveCaptions`, `captionTimeline`, `captionCues`, `CallTimer`,
    `PoorConnectionToast` ported to use `@/avatar` hooks and lounge styles.
    Same behaviour as the web app.
  - Verify: `npm test tests/lounge/captions.test.ts tests/lounge/callTimer.test.tsx`
    (port the web app's caption tests where they exist)
  - Files: `src/components/lounge/LiveCaptions.tsx`, `src/components/lounge/captionTimeline.ts`, `src/components/lounge/captionCues.ts`, `src/components/lounge/captionDebug.ts`, `src/components/lounge/useVoiceMeter.ts`, `src/components/lounge/CallTimer.tsx`, `src/components/lounge/PoorConnectionToast.tsx`, `src/components/lounge/LoungeCall.module.css`, `tests/lounge/captions.test.ts`, `tests/lounge/callPieces.test.tsx`, `tests/lounge/harness.tsx`
  - Note: this repo's stricter lint/types needed small rewrites, behaviour kept: the voice meter's state moved out of a React ref, and the timer, caption start and toast reset no longer set state inside an effect.

- [x] **L7: `LoungeMessagesPanel`**
  - Acceptance: ports `WA/MessagesPanel.tsx` minus every X-ray / report /
    activity / attachment prop and the `+` menu. Shows the transcript from
    `useChatHistory` (partial and interrupted states), auto-scrolls to the end,
    sends typed text through `useTextChat`, Enter sends, Shift+Enter newline,
    empty input disabled.
  - Verify: `npm test tests/lounge/LoungeMessagesPanel.test.tsx` — typed send calls
    the text-chat hook; no attach button; no forbidden words
  - Files: `src/components/lounge/LoungeMessagesPanel.tsx`, `src/components/lounge/MessageBubble.tsx`, `tests/lounge/LoungeMessagesPanel.test.tsx`
  - Note: also no "@" patient mentions (clinic-only); the hint reads "Enter to send · Shift+Enter for a new line".

- [x] **L8: `LoungeCallStage` + `LoungeCallControls`**
  - Acceptance: ports `WA/AvatarCallStage.tsx` full-screen mode only: video
    (reuse this repo's `AvatarVideo`), top bar (status pill left, rec-dot timer
    right, **no minimise button**), captions on by default, poor-connection
    toast, controls = mute, captions, messages, end (with confirm); Messages
    drawer on the right (bottom sheet < 640 px), opens when the stream is ready;
    Escape → confirm, Escape again → cancel; ended/error → "Talk again" /
    "Try again" + "Close"; auto-close 3 s after a clean end; leave animation
    skipped under reduced motion.
  - Verify: `npm test tests/lounge/LoungeCallStage.test.tsx` with `tests/avatar/fakeSession.ts`
    — controls present, Escape flow, ended → `onClose`, no forbidden words
  - Files: `src/components/lounge/LoungeCallStage.tsx`, `src/components/lounge/LoungeCallControls.tsx`, `src/components/lounge/LoungeAvatarVideo.tsx`, `src/components/lounge/LoungeStatusPill.tsx`, `src/components/lounge/buttons.tsx`, `src/components/lounge/LoungeCall.module.css`, `src/app/lounge/[embedKey]/LoungeApp.tsx`, `tests/lounge/LoungeCallStage.test.tsx`, `tests/lounge/LoungeApp.test.tsx`
  - Notes:
    - Icons come from the repo's existing `components/ui/icons`; no lounge icons file was needed.
    - The video is the web app's AvatarVideo (Dr. E's clip on the studio wall while connecting), not this repo's bubble-embed one.
    - `LoungeApp` keeps the call screen up from Start talking until it is closed, so "Call ended", errors and Try again are seen; L9 builds on this.
    - Found a bug in the shared session layer: after the avatar or server ends a call, `src/avatar` keeps the dead session and `startSession` silently does nothing until `stopSession` is called. The lounge works around it (Talk again / Try again / Close all release the session first). The bubble embed's "Start again" has the same bug; fixing it in `src/avatar` is outside this spec — ask first.
    - Checkpoint C (a real call) is not done: the browser pane blocks the microphone. Needs a real browser.

  **Checkpoint C** — real call end to end in a browser via the sandbox page.

- [ ] **L9: `LoungeApp` wiring + `surface` footprint**
  - Acceptance: `LoungeApp` shows `LoungeRest` while not active and
    `LoungeCallStage` while active; closing the stage stops the session and
    returns to the landing with "Talk again". Footprints are on, with a
    `widget_loaded` carrying `surface: "lounge"`; `mic_granted` / `mic_refused`
    tracked; `widget_opened` / `widget_closed` on call start / close.
    Schema: `surface` optional enum on `widget_loaded`; `EmbedWidget` sends
    `surface: "embed"`.
  - Verify: `npm test tests/telemetry tests/lounge/LoungeApp.test.tsx` — old batches without
    `surface` still validate; lounge batch carries it
  - Files: `src/app/lounge/[embedKey]/LoungeApp.tsx`, `src/telemetry/schema.ts`, `src/telemetry/useFootprints.ts`, `src/app/embed/[embedKey]/EmbedWidget.tsx`, `tests/lounge/LoungeApp.test.tsx`

  **Checkpoint D** — a lounge call writes attributed footprints.

- [ ] **L10: E2E, docs, responsive pass**
  - Acceptance: `e2e/lounge.spec.ts`: allowlisted host page frames the lounge
    and shows the landing; disallowed origin blocked; direct open 404; Start
    talking (mocked session) → stage → end → landing. `docs/embedding.md` gains
    a "Lounge" section with the iframe tag, the `allow` attribute warning and
    sizing advice. Checked at 360, 768 and 1280 px wide. At phone width the Start talking button is below the fold (as on the original page); decide whether to bring it up.
  - Verify: `npm run typecheck && npm run lint && npm test && npm run e2e && npm run build`
  - Files: `e2e/lounge.spec.ts`, `docs/embedding.md`, `src/components/lounge/lounge.module.css`

  **Checkpoint E** — every success criterion in SPEC-lounge.md ticked.
