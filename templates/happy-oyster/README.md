# HappyOyster

A Next.js + TypeScript frontend for four Happy Oyster experiences on Reactor: **Adventure 1.5** worlds with sound that you walk with your keyboard and change with text, **Adventure 1.0** worlds you explore with movement controls, **Directing** worlds you steer with text and transport controls, and **Acting** characters that act and speak in an image-conditioned scene.

```text
┌────────────────────────────────────────────────────────────┐
│ HappyOyster   Adventure 1.5 · 1.0 · Directing · Acting     │
├─────────────────────────┬──────────────────────────────────┤
│ Connection              │                                  │
│ World / character setup │         live video               │
│ Saved world / character │  (+ sound for 1.5 and Acting)    │
│ Performance controls    │                                  │
│ Text directions         │                                  │
└─────────────────────────┴──────────────────────────────────┘
```

## Quick start

```bash
cp .env.example .env.local
# Set REACTOR_API_KEY in .env.local (reactor.inc/account/api-keys).
pnpm install
pnpm dev
```

Open [localhost:3000](http://localhost:3000). The app opens on Adventure 1.5. Switching experiences closes the previous session and opens a fresh setup screen. A missing API key shows a setup landing.

The server exchanges your API key for a session JWT scoped to the four Happy Oyster models. The browser keeps that same token for every hop of a session, including uploads. The API key stays on the server.

## What you can do

- **Adventure 1.5.** Pick an example world, or write a prompt and add an opening image. The world builds in about 30 seconds, then the travel starts with video and sound. Hold WASD to walk and the arrow keys to look, jump, sprint, pick things up, play an action such as wave, and send an instruction such as "night falls" to change the scene. A travel lasts 1, 2, 5 or 10 minutes. **Snap last 10s** previews the last seconds and saves them as an MP4. When the travel ends you can travel the same world again, or copy its `world_id` and attach it in a later session.
- **Adventure 1.0.** Choose a featured world, build from a prompt and a first-frame image, or attach a saved world ID. Explore with WASD, look controls, and world-specific actions.
- **Directing.** Create or attach a world, send directions, pause/resume, and rewind while paused.
- **Acting.** Describe a character and scene, provide one opening image (upload or public URL), and choose 480p/720p and portrait/landscape. Choose the photorealistic café friend or cartoon axolotl to load a matching image and prompt.
- **Reuse a character.** Copy its character ID and paste it into the ID field, then use **Start character** in a later Acting session. Character IDs and world IDs belong to different models, and an Adventure 1.5 `world_id` does not open in Adventure 1.0.
- **Direct a performance.** Start the character, send text directions including dialogue, pause/resume, or end and start again. Video and voice play together; there is no microphone input or guaranteed verbatim speech control.

Character creation can take several minutes. If a performance does not start, or its video does not come back after a resume, the sidebar shows the error or the stalled frame. End the performance and start the character again.

The café friend and axolotl assets, prompts, and dialogue remain editable. Their names, images, scene prompts, and defaults are grouped in `components/happy-oyster/avatar/lib/prompts.ts`. Selecting a preset prepares the form and visibly selects its original PNG. **Create and start** connects if needed, uploads the image, creates the character, waits for its ready snapshot, and starts one performance. **Start character** combines connection, attachment, readiness, and start. Both actions use your own API key; selecting a preset alone makes no model call. No shared account character IDs are included.

## SDK status

Adventure 1.5 uses the generated `@reactor-models/happy-oyster-adventure-1-5` client, pinned exactly at `0.1.1`. The provider, hooks and video view come from `/react`; the param and message types come from `/core`, and so does the `MODEL_NAME` that the token route scopes to. It needs `@reactor-team/js-sdk` 3.5.0 or later. `pnpm-workspace.yaml` exempts this version from the package-age gate too.

Adventure 1.0 and Directing use the published `@reactor-models/happy-oyster@1.0.1` facade. Earlier versions cannot start a travel. Acting uses the standard generated `@reactor-models/happy-oyster-acting` client, following the other model examples. Mount `HappyOysterActingProvider` from `/react` with `jwtToken={fetchToken}` and `connectOptions={{ autoConnect: false }}`, then use `useHappyOysterActing()` for typed commands. Handler hooks receive broadcasts; `getState()` and `endPerformance()` return correlated replies on the awaited call. The token route imports Acting's `MODEL_NAME` from `/core`.

Acting installs `@reactor-models/happy-oyster-acting@0.1.0`, pinned exactly. `pnpm-workspace.yaml` exempts only that version from the package-age gate.

**StrictMode is off:** `ReactorProvider` in the base SDK (seen on 3.0.2, 3.3.0 and 3.5.0) throws a disposed-instance error when React 19 StrictMode mounts it twice in development. `next.config.ts` sets `reactStrictMode: false` until the SDK handles this, as the `pixverse-r2-director` and `pixverse-r2-persona` templates do. Production mounts once and is not affected.

## How it works

The experience is selected before connecting and providers are keyed by mode. The world adapter uses its existing `HappyOysterProvider`; Acting mounts its generated `HappyOysterActingProvider`. The providers are mutually exclusive, never nested. Switching experiences unmounts the previous provider and its media. The Acting code lives in `components/happy-oyster/avatar/`.

All four modes share the connection panel and horizontal example tiles. Acting keeps its example characters, creation form and paste-ID form visible together during setup. The character-ID field starts empty. IDs are copied and pasted; this app does not store them in browser storage. The Acting view uses the same wide video frame and left controls as the world views. Image uploads show the actual selected filename and preview. The horizontal preset thumbnails crop only the preview; uploads retain the full original portrait PNG and its matching shape validation. Copied same-app preset URLs (including Next image previews) resolve to the original PNG upload; other local/private image URLs ask for an upload instead.

Adventure 1.5 follows `connect → createWorld / attachWorld → ready snapshot → startTravel`, driven by the phase in [`Adventure15Session.tsx`](components/happy-oyster/adventure-1-5/Adventure15Session.tsx). World flows in Adventure 1.0 and Directing remain `connect → createWorld / attachWorld → startTravel`. Acting follows `connect → createCharacter / attachCharacter → ready snapshot → startPerformance`. Commands that return data are read from their awaited calls; `ActingSession.tsx` mirrors broadcast session state/errors for the UI and applies awaited `getState()` replies only in their originating connection epoch. A newer broadcast wins over an older reply. It resets its local view immediately on disconnect; media tracks remain owned by the stock SDK.

## Configuration

| Variable                       | Purpose                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `REACTOR_API_KEY`              | Server-only key used to mint scoped session JWTs.                                                 |
| `NEXT_PUBLIC_REACTOR_API_URL`  | Optional API URL; defaults to `https://api.reactor.inc`.                                          |
| `NEXT_PUBLIC_HO_LOCAL_RUNTIME` | `1` enables the existing Adventure 1.0/Directing local runtime path. Adventure 1.5 and Acting are disabled in this mode. |

## Code tour

| File                                                                                                         | Responsibility                                                    |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| [`app/HappyOysterApp.tsx`](app/HappyOysterApp.tsx)                                                           | Shared header, experience selector, mutually exclusive providers. |
| [`components/happy-oyster/adventure-1-5/Adventure15Session.tsx`](components/happy-oyster/adventure-1-5/Adventure15Session.tsx) | Adventure 1.5 snapshot, and the walk from a picked world to a live travel. |
| [`components/happy-oyster/adventure-1-5/World.tsx`](components/happy-oyster/adventure-1-5/World.tsx) | Example worlds, composer, attach by id, and the travel deck. |
| [`components/happy-oyster/adventure-1-5/Controls.tsx`](components/happy-oyster/adventure-1-5/Controls.tsx) | Held keys, one-shot actions, and instructions. |
| [`components/happy-oyster/adventure-1-5/SnapClip.tsx`](components/happy-oyster/adventure-1-5/SnapClip.tsx) | Clip capture, preview, and download. Only Adventure 1.5 is recorded. |
| [`app/lib/command.tsx`](app/lib/command.tsx) | Reads a refused command off its own call. Adventure 1.5 uses it. |
| [`components/happy-oyster/ho-client.tsx`](components/happy-oyster/ho-client.tsx)                             | Existing world SDK adapter.                                       |
| [`components/happy-oyster/use-world-session.ts`](components/happy-oyster/use-world-session.ts)               | Phase-driven world setup and travel.                              |
| [`components/happy-oyster/avatar/AvatarExperience.tsx`](components/happy-oyster/avatar/AvatarExperience.tsx) | Acting provider and sidebar/stage composition.                    |
| [`components/happy-oyster/avatar/ActingSession.tsx`](components/happy-oyster/avatar/ActingSession.tsx) | Local broadcast snapshot, awaited reply guards, disconnect cleanup. |
| [`components/happy-oyster/avatar/Character.tsx`](components/happy-oyster/avatar/Character.tsx)               | Image input, character creation, and pasted-ID attachment.         |
| [`components/happy-oyster/avatar/Performance.tsx`](components/happy-oyster/avatar/Performance.tsx)           | Phase-gated transport, directions, and character-ID copying.  |
| [`components/happy-oyster/avatar/Stage.tsx`](components/happy-oyster/avatar/Stage.tsx)                       | Generated video/audio view; stalled-frame status stays in the sidebar.             |
| [`lib/reactor-auth.ts`](lib/reactor-auth.ts)                                                                 | Stable token resolver; rotation only before a fresh connection.   |
| [`app/api/reactor/token/route.ts`](app/api/reactor/token/route.ts)                                           | Server-only exchange scoped to the four models.                  |
| [`skill/SKILL.md`](skill/SKILL.md)                                                                           | Extension guide and command/lifecycle contracts.                  |

## Going further

Read the bundled skill before extending. Useful additions include pointer controls for Adventure 1.0 and touch controls for Adventure 1.5, and measured feedback on instruction responsiveness.

Next.js 15 · React 19 · TypeScript · Tailwind CSS · Reactor typed model clients.
