# Plan: `lounge`

Spec: [SPEC-lounge.md](../SPEC-lounge.md) · Tasks: [todo-lounge.md](todo-lounge.md)

## Decisions taken from the approved spec

The spec was approved with its open questions unanswered, so its defaults stand.
Each one is easy to change later and is isolated to one file:

| Question | Default used | Where it lives |
|---|---|---|
| Where it lives | `dre-video-avatar`, route `/lounge/[embedKey]` | `src/app/lounge/` |
| Ticker copy | Patient-facing examples, same for every key, no X-ray card | `src/components/lounge/snippets.ts` |
| Clinic actions | None beyond what the key's ElevenLabs agent does | — (no `dre-ai-agent` calls) |
| Subtitle | "Ask anything about your visit, by voice or text." | `LoungeRest.tsx` |
| Footprints | `widget_loaded` gains optional `surface: "embed" \| "lounge"` | `src/telemetry/schema.ts` |

## Components and dependencies

```
          ┌──────────────────────────────┐
          │ L1 resolveEmbed (server)     │  extracted from /embed page
          └──────────────┬───────────────┘
                         │
 ┌───────────────┐   ┌───┴──────────────────┐   ┌──────────────────────┐
 │ L2 proxy      │   │ L3 /lounge route     │   │ L4 theme + assets    │
 │ matcher       │   │ (page/layout/app)    │   │ lounge.module.css,   │
 └───────────────┘   └───┬──────────────────┘   │ portrait.png         │
                         │                      └──────────┬───────────┘
                         │          ┌──────────────────────┤
                         │   ┌──────┴───────┐       ┌──────┴────────────┐
                         │   │ L5 LoungeRest│       │ L6 call primitives│
                         │   │ (landing)    │       │ Timer, Captions,  │
                         │   └──────┬───────┘       │ PoorConnection    │
                         │          │               └──────┬────────────┘
                         │          │               ┌──────┴────────────┐
                         │          │               │ L7 Messages panel │
                         │          │               └──────┬────────────┘
                         │          │               ┌──────┴────────────┐
                         │          │               │ L8 LoungeCallStage│
                         │          │               └──────┬────────────┘
                         └──────────┴──────┬───────────────┘
                                    ┌──────┴────────┐
                                    │ L9 LoungeApp  │  rest ↔ call, footprints
                                    └──────┬────────┘
                                    ┌──────┴────────┐
                                    │ L10 E2E + docs│
                                    └───────────────┘
```

## Implementation order (vertical slices)

1. **Plumbing first (L1–L3).** Extract `resolveEmbed()` from
   `src/app/embed/[embedKey]/page.tsx` with no behaviour change, proven by the
   existing embed tests staying green. Add `/lounge/:path*` to the proxy matcher.
   Stand up `/lounge/[key]` rendering a placeholder inside `AvatarProvider` with
   the grant. **Checkpoint A:** framed from an allowlisted origin → placeholder;
   address bar → 404; wrong origin → CSP blocks.
2. **Landing (L4–L5).** Port the DRE theme (only selectors used) and the
   landing. **Checkpoint B:** `/lounge/<key>` at rest matches the Talk to Dr. E
   design side by side; mic-permission notices work; Start talking starts a
   session.
3. **Call (L6–L8).** Port captions, timer, poor-connection toast, a Messages
   panel with no attach path, and the full-frame call stage. **Checkpoint C:**
   a real call end to end: speak, read captions, type in Messages, mute, end,
   Talk again.
4. **Wire-up and telemetry (L9).** `LoungeApp` switches rest ↔ call, records
   footprints with `surface: "lounge"`. **Checkpoint D:** a lounge call
   produces footprints attributed to key + origin + surface.
5. **Proof and docs (L10).** Playwright spec, `docs/embedding.md` section,
   responsive pass at 360 px. **Checkpoint E:** all success criteria in the
   spec ticked; `typecheck && lint && test && build` green.

## Porting rules

- Source of truth for look and behaviour: `dre-web-app/src/components/assistant/VideoAvatarWidget/`
  (`page/TalkToDrEPage.*`, `AvatarCallStage.tsx`, `CallControls.tsx`,
  `MessagesPanel.tsx`, `LiveCaptions.tsx` + `captionTimeline.ts`/`captionCues.ts`,
  `CallTimer.tsx`, `PoorConnectionToast.tsx`, `VideoAvatarWidget.module.scss`).
- Session hooks come from this repo's `@/avatar`, not the web app's copy. Where
  the two differ (e.g. `AvatarConfig` requires `avatarId` here), adapt the
  component, not `src/avatar`.
- SCSS → plain CSS Modules: variables become CSS custom properties on the lounge
  root; nesting is kept where Next's CSS supports it, flattened otherwise. No
  `sass` dependency.
- Anything importing `xray/`, `report/`, `tasks/`, `activity/`, `workspace/`,
  `@services/api/*`, `@helpers/*` from the web app is **not** ported.
- New files follow this repo's style (double quotes, 2-space, `clsx`).

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Extracting `resolveEmbed` changes `/embed` behaviour | Pure move first, verified by existing `tests/embed/*` and `e2e/embed.spec.ts` before anything else touches it |
| Ported CSS is 3,100 lines in the source; copying all of it bloats and drifts | Port only selectors the lounge components reference; a unit test renders every component, so a missing class shows up as an unstyled element in review, not a crash |
| `LiveCaptions` depends on the web app's caption timeline tuned to its SDK copy | Both repos use the same vendored SDK; port `captionTimeline.ts` + `captionCues.ts` with their tests |
| Hand-written iframe without `allow="microphone"` | Existing `blocked_by_embedder` permission state shows "This page hasn't allowed microphone access"; docs show the full tag |
| Footprint schema change rejects old clients or new ones | Field is optional; old batches still validate; test both |
| The CloudFront portrait video is cross-origin inside a cross-origin iframe | It is a plain `<video src>` (no CORS needed for playback); still image `poster` covers failure |

## Parallelisable

After L1–L3: **L4/L5 (landing)** and **L6/L7 (call primitives + messages)**
touch different files and can proceed independently. L8 needs L6–L7; L9 needs
L5 and L8.

## Out of scope

X-ray, image upload, reports, background tasks, `dre-ai-agent`, minimise to a
floating widget, per-key ticker copy (schema change), host↔iframe bridge for
the lounge (it fills its frame, so nothing to resize), dark theme.
