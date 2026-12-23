# XMAX X2.2

A Next.js app for editing live video with XMAX X2.2 on Reactor. Pick a look and press start: try on an outfit or become a character on your camera, or press a still picture and drag it to life.

```text
┌──────────────────────┬──────────────────────────────────────┐
│ Connection           │                                      │
│ Virtual try-on       │   Edited video                       │
│ Character swap       │   drag anything on it                │
│ Drag control         │                          ┌─────────┐ │
│ Make your own look   │                          │ source  │ │
└──────────────────────┴──────────────────────────┴─────────┴─┘
```

## Quick start

Run these commands from this folder:

```sh
cp .env.example .env
pnpm install
pnpm dev
```

Set `REACTOR_API_KEY` in `.env` before opening [localhost:3000](http://localhost:3000). Get a production key from the [Reactor dashboard](https://reactor.inc). The server exchanges the key for a short-lived JWT scoped to `reactor/xmax-x2-2`; the browser never receives the API key. A missing key opens a setup page.

A session bills from the moment it opens until you press **Disconnect** or close the page.

## What you can do

- **Try something on, or become someone.** Pick a look and press **Start with your camera**. Each look is a tuned prompt with a reference picture.
- **Drag a still picture.** Pick a look under **Drag control**, press **Start dragging**, then pull the subject with a mouse or up to eight fingers. A gold trail follows each drag. Dragging works on the camera looks too.
- **Compare.** Your source plays as an inset on the edited video. Hold it to swap the two.
- **Switch looks live.** Pick another look during a session. A change that the model can't make in place, such as a new source, restarts the edit in the same session.
- **Make your own look.** Choose the camera, a clip or an image, add a reference picture if you want one, and write a prompt. An empty prompt uses a default that fits your choices.

Clips and images are center-cropped to 16:9 and streamed from the browser; they are never uploaded. A reference picture is uploaded.

## Writing a prompt

- Describe one concrete subject, and say what stays still: "The background stays exactly the same."
- For something you drag, say that it moves "along the drag trajectory".
- With a reference picture, say what to take from it: the garment, the character, the object.

The prompts in [app/lib/looks.ts](app/lib/looks.ts) follow these rules.

## Code tour

| File                                                                   | Purpose                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| [app/lib/looks.ts](app/lib/looks.ts)                                   | The looks, their prompts, and when a change needs a reset    |
| [app/components/useEditor.ts](app/components/useEditor.ts)             | Runs a look: source, connect, publish, reference, prompt     |
| [app/lib/source.ts](app/lib/source.ts)                                 | Turns a camera, clip or image into a live video track        |
| [app/components/Stage.tsx](app/components/Stage.tsx)                   | The poster, the edited video, and the source inset           |
| [app/components/PointerOverlay.tsx](app/components/PointerOverlay.tsx) | Turns drags into four-frame windows, and draws the trail     |
| [app/components/OwnLook.tsx](app/components/OwnLook.tsx)               | The form for your own look                                   |
| [app/lib/command.tsx](app/lib/command.tsx)                             | `run()`: sends a command and reads its refusal off the call  |
| [app/XmaxX22App.tsx](app/XmaxX22App.tsx)                               | Typed provider, memoized JWT resolver, page layout           |
| [app/api/reactor/token/route.ts](app/api/reactor/token/route.ts)       | Server-side scoped token exchange                            |
| [public/clips/CREDITS.md](public/clips/CREDITS.md)                     | Where the sample clips come from                             |

`pnpm test` runs the tests in `app/lib`.

## Extend it

Read [skill/SKILL.md](skill/SKILL.md) for the typed API, session order, authentication rules, and extension checklist. To add a look, add an entry to `LOOKS` in [app/lib/looks.ts](app/lib/looks.ts). The app uses the [`@reactor-models/xmax-x2-2`](https://www.npmjs.com/package/@reactor-models/xmax-x2-2) package. Keep its exact version pin, the lockfile, and the `pnpm-workspace.yaml` release-age exclusion in sync when upgrading.

Next.js 15 · React 19 · TypeScript · Tailwind CSS v4 · Reactor typed SDK · Reactor design tokens
