---
name: building-xmax-x2-2-frontends
description: Extend this XMAX X2.2 app with new looks, typed controls, source media, reference images, and four-frame drag windows while preserving its session and authentication behavior.
---

# Extend this XMAX X2.2 app

XMAX X2.2 edits a live video source using text instructions, a reference image, and drag points. This app streams camera, clip, or still-image frames into `source` and displays `main_video`. Extend it by producing source media, sending typed commands, and rendering the model's confirmed state.

## The four concepts

| Concept    | App surface                                                                           |
| ---------- | ------------------------------------------------------------------------------------- |
| Connection | `useXmaxX22()` exposes `status`, `connect`, `disconnect`                              |
| Commands   | `setPrompt`, `setPointers`, `setReferenceImage`, `reset`                              |
| Messages   | `useXmaxX22StateUpdate`, `useXmaxX22GenerationStarted`, `useXmaxX22GenerationStopped` |
| Tracks     | `publish("source", track)`, `unpublish("source")`, `<XmaxX22MainVideoView />`         |

This app pins `@reactor-models/xmax-x2-2` to an exact version. Import model types, commands, hooks, and video views from that typed package. Inspect the installed package when adding a helper; do not declare a second model client or guess generated exports.

## Looks

A look is a prompt, an optional reference image, and a source. A session runs one look at a time, and `app/lib/looks.ts` holds them all. To add one, put its pictures in `public/looks` and add an entry to `LOOKS` with the helper for its group:

```ts
wear("raincoat", "Raincoat", "yellow raincoat"); // raincoat.jpg + raincoat-reference.jpg
become("astronaut", "Astronaut", "astronaut"); // astronaut.jpg, tile and reference
drag("kite", "Fly the kite", "The kite follows the drag trajectory. …", [
  { x: 0.4, y: 0.6 }, // where to press
  { x: 0.7, y: 0.3 }, // where to pull; the hint on the stage shows this
]);
```

The arguments are the picture's name, the title, and the words for the subject. A tile picture is 16:9; a reference picture is square, with one subject on a plain backdrop. For a prompt that doesn't fit a helper, write the `Look` object out.

Prompt rules that hold up in practice:

- Describe one concrete subject, not a category or a mood.
- Say what stays still: the face, the background, the camera.
- For a dragged subject, use the words "along the drag trajectory".
- With a reference image, name what to take from it.

## Phases

```text
Not connected → Connecting → Waiting for capacity → Ready
                                                      │
                               publish, reference, setPrompt (including "")
                                                      ↓
                                                  Generating
                                                      │
                                                    reset
                                                      ↓
                                               Waiting for prompt
```

| Phase         | What the page shows                                            |
| ------------- | -------------------------------------------------------------- |
| Not connected | The look's picture and a start button                          |
| Starting      | The source at full size, with the current step                 |
| Generating    | The edited video, the source inset, drags, and live look swaps |

There is no Connect button: `connectOptions={{ autoConnect: false }}`, and the start button connects. Generation needs source frames as well as a prompt. The model has no separate `start`, `pause`, or `resume` command.

## The order of a session

`app/components/useEditor.ts` is the only code that opens a source, publishes to `source`, or sends `set_reference_image`, `set_prompt` and `reset`. `apply()` runs these steps:

1. Open the source. A blocked camera then costs no session.
2. Connect, and wait until the session is ready.
3. Publish the track. A second source replaces the first: unpublish, publish, then wait a moment for the last frames of the old one.
4. Reset, but only where the edit can't change in place. `needsReset()` in `looks.ts` decides.
5. Upload the reference and await its acceptance.
6. Send the prompt, which starts the run or changes it from the next block.

Presses are queued and the newest wins. After every `await`, `apply()` checks `stale()` and stops when a newer press or `stop()` has come in. Keep that check after any step you add.

## Add a control

Choose the phase first. Send a command only when `status === "ready"`; use the snapshot's `generating` flag when it also needs output. Keep drafts separate from model-confirmed state, as `OwnLook.tsx` does: nothing is sent until its button is pressed.

| Intentionally absent   | Extension path                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| Saved gesture playback | Drive `setPointers({ frames })` from a recorded path, retaining four chronological frames |
| Another source         | Add a kind to `SourceChoice` and return its track from `openSource()`                     |
| Recording              | Verify recording support, then add suitable shared media helpers                          |

All four commands of the model are already in use. Do not add pause, seed, resolution, or other unsupported commands.

## Authentication

`app/api/reactor/token/route.ts` exchanges the server-only `REACTOR_API_KEY` for `{ jwt, expires_at }`. Preserve its `Cache-Control: private, no-store` response and session-scoped `authorization_details`, which allow only `reactor/xmax-x2-2` with a bounded `max_sessions` budget. The scoped model name must equal the provider's model name.

The module-scope `fetchToken` resolver in `XmaxX22App.tsx` memoizes one JWT until shortly before expiry and coalesces concurrent requests. It fetches with `cache: "no-store"`. A session belongs to the JWT that created it, so do not replace memory caching with HTTP caching or mint a new token on every request. The client and token route read the same API URL from `app/lib/config.ts`.

## State snapshots

`useXmaxX22StateUpdate` feeds `app/lib/state.ts`. The reducer preserves object identity when workspace values are unchanged. It leaves out the drag points, so their updates do not render the whole page.

```tsx
useXmaxX22StateUpdate((message) => setSnapshot(message));
useEffect(() => {
  if (status === "disconnected") setSnapshot(null);
}, [status]);
```

Clear every new local snapshot on disconnect. Gate live UI with connection status as well as snapshot fields so an old session cannot leave controls visible during reconnect. `prompt === null` means no instruction has been set; `prompt === ""` is an intentional drag-only instruction. Do not use truthiness to distinguish those states.

## Commands and acknowledgments

| Typed command                            | Wire command          | Completion                                        |
| ---------------------------------------- | --------------------- | ------------------------------------------------- |
| `setPrompt({ prompt })`                  | `set_prompt`          | Accepted prompt, or `undefined` on refusal        |
| `setPointers({ frames })`                | `set_pointers`        | Newest accepted points, or `undefined` on refusal |
| `setReferenceImage({ reference_image })` | `set_reference_image` | Decoded dimensions, or `undefined` on refusal     |
| `reset()`                                | `reset`               | Bodyless completion; confirm state from snapshot  |

Await commands whose results drive a following step. The frame sampler sends one window at a time through `run()`, so a refused window shows the model's reason: `run()` needs one `set_pointers` call in flight to tell whose refusal is whose. A window that comes up while a send is pending is skipped, and the next tick sends a newer one. The end of a drag is never dropped; it waits for the pending send.

```ts
const { run } = useCommand(); // app/lib/command.tsx
const reference = await uploadFile(file, { name: file.name });
const image = await run("set_reference_image", () =>
  setReferenceImage({ reference_image: reference })
);
if (!image.ok) return; // <CommandError /> shows the model's reason
const prompt = await run("set_prompt", () =>
  setPrompt({ prompt: "replace the subject with the reference character" })
);
if (prompt.ok) showAccepted(prompt.reply?.prompt);
```

Use the awaited command reply for acknowledgments. Subscriptions belong to model broadcasts. A refused command resolves `undefined` and never rejects; the model's code (`invalid_image`, `invalid_points`) and reason arrive on the SDK `error` event for that call, with `operation: "sendCommand"`. `run()` in `app/lib/command.tsx` collects that event for the span of the call and returns either the reply or the refusal, and `<CommandError />` shows the latest refusal. Read refusals off the call, never off `lastError`: the SDK mirrors refusals there next to connection failures, so the error history in the status panel reads `useSessionError()`, which skips command failures. Do not treat a resolved bodyless command as proof that an optimistic selection was applied.

| Broadcast            | Handling                                                              |
| -------------------- | --------------------------------------------------------------------- |
| `state_update`       | Full snapshot on connect and observable changes                       |
| `generation_started` | Optional reaction to a run beginning; dimensions also arrive in state |
| `generation_stopped` | Cover stale output; this app hides the output while `generating` is false        |

Live reference replacements apply from the next block and emit no `generation_stopped` or new `generation_started`; the edit moves toward the new reference over the next few blocks. The block that applies the image takes longer, so expect one short output pause. `reset` clears the reference, the prompt and the drag points, so send all of them again after it.

## Four-frame drag windows

`PointerOverlay.tsx` observes the published source track with `requestVideoFrameCallback`. It samples the current pointer positions once per source frame, shifts a four-entry window, and calls `setPointers`.

Each call contains exactly four arrays, oldest to newest. Each array contains zero to eight `{ x, y }` objects normalized to the output frame, with `(0, 0)` at top left and `(1, 1)` at bottom right. Pointer capture and `touch-action: none` preserve gestures across pane boundaries. The overlay covers the video exactly, because `Stage.tsx` gives its box the output's own shape, so no letterbox math is needed. The camera is shown mirrored, so its points are flipped back before they are sent.

```ts
await setPointers({
  frames: [
    [],
    [{ x: 0.4, y: 0.5 }],
    [{ x: 0.45, y: 0.5 }],
    [{ x: 0.5, y: 0.5 }],
  ],
});
await setPointers({ frames: [[], [], [], []] });
```

Four empty arrays end a drag. Releasing only one touch keeps the remaining touches active. The state snapshot's `pointers` field echoes only the newest frame as numeric `[x, y]` pairs; it is not the four-frame request shape. A block without a new window holds the previous window's newest positions.

## Source ownership and media

`openSource()` in `app/lib/source.ts` returns a track and a `close()`. `useEditor` owns both: it publishes the track and closes the source when another one replaces it or the session ends. Never have a second component publish the same slot. The overlay and the inset observe the source without stopping it. Clips and images are drawn to a 24 fps canvas; this does not guarantee the model's output rate.

The looks and sample clips are bundled locally. Do not replace a prompt that a person wrote when they pick an image.

## Brand and common mistakes

Use the CSS tokens from `@reactor-team/ui/styles.css` and the local components in `app/components/ui`. Importing interactive UI-library components into a server component can introduce client-hook errors.

Avoid singular `setPointer`, `active` request fields, nonempty-only prompt validation, reconstructed state from button clicks, stale snapshots after reconnect, fire-and-forget reference uploads, multiple source publishers, and assumptions that output resolution or frame rate is fixed.

## Extension checklist

- Status-gate commands and use snapshots for confirmed state.
- Await conditioning replies before dependent commands; display refusals.
- Preserve the scoped, no-store token route and memoized resolver.
- Keep exact SDK version and release-age exception synchronized.
- Verify source and output playback, look swaps, a stop while starting, disconnect/reconnect, and missing-key setup.
- Exercise empty prompts, four-frame windows, eight-touch limits, cancellation, and mirrored camera coordinates.
- Verify capture request, preview, download and playback before adding recording claims.
- Run `pnpm test`, `pnpm build` and `pnpm exec tsc --noEmit`.
