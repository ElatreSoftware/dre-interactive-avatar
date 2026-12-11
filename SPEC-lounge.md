# Spec: DRE Lounge (`lounge`)

> Status: **draft — awaiting approval.** No code is written until this is approved.

## Objective

Give a customer **one `<iframe>` tag** they paste into their own page. Inside it renders
the **"Talk to Dr. E" experience** from `dre-web-app` (`/v2/talk-to-dr-e`), in the
**DRE theme**, so a visitor can talk to Dr. E by voice or text — **without any X-ray
upload / analysis**.

Today there are two halves that don't meet:

| | `dre-web-app` `/v2/talk-to-dr-e` | `dre-video-avatar` `/embed/[embedKey]` |
|---|---|---|
| Look | Full DRE design: word-by-word heading, scrolling snippet cards, looping portrait video, liquid-glass "Start talking" pill, full-screen call with captions + Messages drawer | Small launcher bubble → compact call panel, plain Tailwind brand palette |
| Auth | Signed-in clinic user, session minted by `dre-ai-agent` | Public embed key + origin allowlist + signed grant, session minted by this service |
| Framable by third parties | No | Yes (`frame-ancestors` per key) |
| X-ray / reports / tasks | Yes | No |

The Lounge = **the left column's look, on the right column's plumbing.**

### User stories

1. As a **customer**, I paste `<iframe src="https://avatar.dr-e.com/lounge/<key>" allow="microphone; autoplay">` into my page and Dr. E's lounge appears, filling the frame.
2. As a **visitor**, I see the "Talk to Dr. E" landing (heading, examples ticker, live portrait), press **Start talking**, grant the mic, and talk to Dr. E full-frame with live captions.
3. As a **visitor**, I can open **Messages** to read the transcript and **type** instead of speak.
4. As a **visitor**, I can mute, toggle captions, end the call, and **Talk again**.
5. As a visitor, I **never** see an X-ray button, "Analyse" menu, "+" attach in the message box, X-ray cards, report cards, or Background tasks.

## Assumptions (correct me now)

1. **It lives in `dre-video-avatar`, not `dre-web-app`.** This repo already owns public embedding: embed keys (Postgres), origin allowlist, `frame-ancestors` in `src/proxy.ts`, signed grants, rate limit, concurrency caps, footprints. `dre-web-app` requires a signed-in clinic user and is not framable.
2. **Route: `/lounge/[embedKey]`** — same key registry, same allowlist, same grant flow as `/embed/[embedKey]`. One key can serve both the bubble embed and the lounge. No new DB table/columns.
3. **Session is minted by this service** (`POST /api/avatar/session` with the grant), using the key's `avatarId` + `dynamicVariables` — *not* `dre-ai-agent`. So Dr. E in the lounge has **no clinic tools** (no booking, notes, recalls) unless the ElevenLabs agent behind the key has them.
4. **Background Tasks and Reports are dropped too**, not only X-ray. In `dre-web-app` they come from `CallWorkspace`, which depends on `dre-ai-agent`, the clinic notification socket, and the signed-in user. Without X-ray they'd be near-empty.
5. **No "minimise to floating widget".** In the web app, minimise hands the call to the corner widget on other pages; inside an iframe there are no other pages. The top-right button is removed (or becomes nothing). Ending the call returns to the landing.
6. **The snippet ticker content changes** — the current cards ("Book Jane Smith a check-up", "Read this panoramic") describe clinic-staff actions and an X-ray. The X-ray card is removed at minimum. See Open Question 2.
7. **"DRE theme" = the `dre-web-app` look**, ported as CSS Modules (SCSS → plain CSS, since this repo has no `sass`): ink `#16223a`, body `#4a566e`, accent `#3182ce`, Inter, the liquid-glass pill, the call stage styles from `VideoAvatarWidget.module.scss` (only the parts used). Light theme only.
8. Same assets: portrait `dr-e-portrait.png` (copied into `public/images/`) and the CloudFront loop video `https://d3goxngvhjobay.cloudfront.net/common/IMG_2675.mp4`.
9. The **existing `/embed/[embedKey]` bubble stays untouched.**

## Tech Stack

`dre-video-avatar`: Next.js 16 (App Router, `src/proxy.ts` not middleware), React 19, TypeScript, Tailwind v4 (+ CSS Modules for the ported theme), Prisma 7 / Postgres, vendored `@elatre/liveavatar-web-sdk`, Vitest + Testing Library, Playwright.
**No new dependencies** (no `sass`, no `lucide-react`) — icons are inline SVG like the source.

## Commands

```
Dev:        npm run dev                 # http://localhost:3000/lounge/<key> (dev allows localhost ancestors)
Typecheck:  npm run typecheck
Lint:       npm run lint
Unit:       npm test
E2E:        npm run e2e
Build:      npm run build
Add a key:  npm run embed:key           # existing script; lounge reuses keys
```

## Project Structure (new / changed)

```
src/app/lounge/[embedKey]/
  page.tsx            → server: key lookup, framing check, parent-origin resolve, allowlist, signGrant
                        (same steps as /embed/[embedKey]/page.tsx — extracted to a shared helper)
  layout.tsx          → noindex metadata, full-bleed root (opaque DRE background, not transparent)
  LoungeApp.tsx       → client: AvatarProvider + footprints + <LoungeRest/> or <LoungeCallStage/>

src/embed/resolveEmbed.ts      → NEW shared server helper used by both /embed and /lounge pages
src/components/lounge/
  LoungeRest.tsx               → landing: heading, ticker, portrait video, Start talking pill, mic notices
  LoungeCallStage.tsx          → full-frame call: video, top bar (status + timer), captions,
                                 controls (mic, captions, messages, end), Messages drawer
  LoungeMessagesPanel.tsx      → transcript + text input; no attach, no X-ray/report/activity cards
  LiveCaptions.tsx, CallTimer.tsx, PoorConnectionToast.tsx
                               → ported from dre-web-app VideoAvatarWidget (adapted to src/avatar hooks)
  lounge.module.css            → ported DRE theme (rest + stage), only selectors actually used
  snippets.ts                  → ticker content (no X-ray card)
public/images/dr-e-portrait.png
src/proxy.ts                   → matcher adds "/lounge/:path*"; same frame-ancestors logic
docs/embedding.md              → new "Lounge (full-page iframe)" section with the iframe snippet
tests/lounge/*.test.tsx        → unit
e2e/lounge.spec.ts             → e2e
```

## Code Style

Follow this repo's conventions (double quotes, 2-space, `clsx`, comments explaining *why*), not `dre-web-app`'s (single quotes, 4-space). Ported components keep their behaviour, not their formatting.

```tsx
"use client";

import { useSession } from "@/avatar";
import styles from "./lounge.module.css";

/** The lounge never offers X-ray or attachments: those need a signed-in clinic. */
export function LoungeCallStage({ title, onEnd }: { title: string; onEnd: () => void }) {
  const { status, isStreamReady } = useSession();
  // ...
}
```

## Testing Strategy

- **Unit (Vitest + Testing Library)**, `tests/lounge/`:
  - Rest view renders heading, ticker (two copies, second `aria-hidden`), Start talking; **no** element matching `/x-?ray|analy[sz]e|upload|attach|tasks|report/i`.
  - Mic `denied` / `unavailable` / `blocked_by_embedder` show the right notice and do not start a session.
  - Call stage: controls present (mute, captions, messages, end); Escape opens end confirmation, Escape again cancels; ended → "Talk again" returns to a fresh session.
  - Messages panel sends typed text via `useTextChat`; has no attach button.
  - `resolveEmbed` helper: unknown key, disabled/expired key, origin not allowed → not found; allowed → grant. (Existing `/embed` tests must still pass unchanged.)
- **E2E (Playwright)**, `e2e/lounge.spec.ts`, sandbox avatar / mocked session route:
  - Allowed origin frames `/lounge/<key>` → landing visible.
  - Disallowed origin → frame blocked by CSP; direct address-bar open (`Sec-Fetch-Dest: document`) → 404.
  - Start talking → call stage appears; end → back to landing.
- Run `npm run typecheck && npm run lint && npm test` before every commit.

## Boundaries

- **Always:** reuse the existing key registry, grant, origin checks, rate limit, concurrency cap and footprints; keep `/embed/[embedKey]` behaviour identical; respect `prefers-reduced-motion`; keep every control keyboard-reachable with labels.
- **Ask first:** adding a dependency (e.g. `sass`); changing the Prisma schema (e.g. a per-key "lounge enabled" flag or custom ticker copy); changing `/api/avatar/session`; touching `dre-web-app`.
- **Never:** any X-ray / image upload path, or a call to `dre-ai-agent` / `xrayAnalysis` APIs; set `X-Frame-Options`; ship a key or secret to the client beyond the public embed key and signed grant; make the lounge framable by an origin not on the key's allowlist.

## Success Criteria

1. An HTML page on an allowlisted HTTPS origin containing only
   `<iframe src=".../lounge/<key>" allow="microphone; autoplay; clipboard-write" style="width:100%;height:100vh;border:0">`
   shows the DRE lounge landing, visually matching `/v2/talk-to-dr-e` at rest (minus the app's sidebar/top bar and the X-ray snippet).
2. Start talking → mic prompt → Dr. E full-frame with captions, status pill, timer, mute/captions/messages/end controls; a full spoken exchange works; typing in Messages works.
3. Zero X-ray, analyse, attach, report or tasks UI anywhere in the lounge (asserted by test).
4. Same page on a non-allowlisted origin: iframe refused by the browser; `curl` to mint a session with that key fails (already true — must stay true).
5. Ending the call (button, Escape-confirm, or avatar hang-up) returns to the landing with "Talk again".
6. Footprints record lounge sessions attributed to the key and parent origin, distinguishable from bubble sessions.
7. Usable from 360 px wide (stacked layout, drawer becomes a bottom sheet) up to desktop.
8. `typecheck`, `lint`, `test`, `build` pass; existing embed tests unchanged and green.

## Open Questions

1. **Where should it live?** I'm assuming `dre-video-avatar` (`/lounge/[key]`) for the public-iframe plumbing. If you instead want it in `dre-web-app` (e.g. a public `/dre-lounge` route), that needs a new public auth path to `dre-ai-agent` — a much bigger change.
2. **Who is the visitor, and what should the example ticker say?** The current cards are clinic-staff actions (booking, notes, recalls). For a patient-facing lounge I'd write patient-style examples ("What are your opening hours?", "Can I book a cleaning?"). Same copy for every key, or per key (needs a schema field — ask-first)?
3. **Should Dr. E in the lounge be able to *do* things** (book appointments, etc.)? With the session minted here, only what the ElevenLabs agent behind the key can do is available — no `dre-ai-agent` tools.
4. **Heading / subtitle copy** — keep "Talk to Dr. E" and replace the subtitle "…share an X-ray, and get the report" with something like "Ask anything — by voice or text."?
5. **Footprints** — tag lounge events with `surface: "lounge"` (schema field addition to the event, no DB migration if stored as JSON), OK?
