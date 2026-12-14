# Agent instructions for create-reactor-app

This repository holds two things: the `create-reactor-app` CLI in `bin/`, and
the templates it scaffolds in `templates/`. Everything here is public-facing —
readers copy these templates verbatim into their own products.

## Contribution policy

Never commit, push, or open a PR without explicit permission from a human
maintainer in the current conversation. Treat creating or updating a remote
branch as publishing.

## How the CLI finds a template

`bin/create-reactor-app.ts` lists `templates/` through the GitHub Contents API,
shallow-clones this repository, moves the chosen folder's contents up to the
destination, and deletes the rest. Two consequences worth holding on to:

- **A folder name in `templates/` is a public identifier**, the `--model <name>`
  a reader types. Renaming one breaks that command for everyone. `MODEL_MAP` in
  `bin/lib.ts` exists for the case where a public model name has to differ from
  its folder; it is empty because every name currently maps 1:1.
- **Templates resolve from the default branch, not the published package.** A
  template fix ships the moment it merges. A change to the CLI itself needs a
  release: bump `version`, merge, then cut a GitHub Release, which publishes to
  npm over OIDC.

Templates are deliberately excluded from the npm tarball (`files` in
`package.json`) — they are ~30 MB, which is why the CLI fetches them by clone.
`.prettierignore` skips `templates/` too, because each template is formatted to
its own conventions rather than the CLI's.

## Rules for a template

The authoring standard is the `scaffold-model-example` workflow in
[reactor-team/ai-skills](https://github.com/reactor-team/ai-skills). Read it
before adding a folder. The rules that matter most often:

- **`skill/SKILL.md` is part of the deliverable.** It is written for someone
  who has cloned the folder and wants to extend it, and it is what agents read.
  A change that leaves the skill describing the old behaviour is incomplete,
  because a stale skill actively teaches the wrong thing.
- **Auth is a server-side API key exchanged for a session-scoped JWT.** The
  route returns `{ jwt, expires_at }` under `Cache-Control: private, no-store`
  and scopes the token with `authorization_details` naming the
  account-qualified model the provider connects with. The client memoizes the
  token in module scope until shortly before expiry and fetches with
  `cache: "no-store"`.

  Both halves are load-bearing. Reactor binds a session to the token that
  created it, so the resolver must return the _same_ token for a session's
  whole life; leaning on the browser HTTP cache for that fails the moment it
  misses, because the refetched token has no sessions bound and every later hop
  403s. Never mint an unscoped token for a browser — that hands out the API
  key's full access. Do not introduce a third-party identity provider: a
  refreshed identity token has the opposite lifetime rule.

- **A command's result belongs on the awaited call, not on a subscription.**
  `@reactor-team/js-sdk` 3.x delivers a handler's answer to the connection that
  asked, correlated by request id, so a listener on an ack fires for any call of
  that command and never on a second client in the session. Read answers off the
  await; keep subscriptions for what the model broadcasts. Which commands answer
  and where a refusal surfaces is per-model — each skill carries its own table.
- **A refusal belongs on the awaited call too.** A model that refuses a
  command fails that command's request with a stable `code` and a reason, and
  only the caller is told. The JS SDK resolves the call `undefined` and emits
  the failure on its `error` event with `operation: "sendCommand"`; the Python
  SDK raises a `ReactorError` from `send_command`. Read it off the call, not
  off a `command_error` listener, and never show it through the connection
  status — the SDK's `lastError` holds refusals as well as connection
  failures. Templates carry `app/lib/command.tsx` (`run()`) for this, with
  a generic refusal for a reply-declaring call that resolves `undefined` with
  no failure attached, and `useSessionError()` for a connection status that
  skips refusals. Copy `templates/fast-h3/app/lib/command.tsx`, with its
  `app/lib/refusal.ts` and its two tests (`refusal.test.mjs`,
  `session-error.test.mjs`), into a new template rather than writing
  another. The copies in `helios`, `vidu-s2-avatar`, `vidu-s2-editing`,
  `visko-orbis-stable` and `visko-orbis-dynamic` also read `command_error`,
  because those models still report a refusal only that way; do not copy
  that part into a new template.
- **Model-specific code comes from the typed `@reactor-models/*` package.** The
  deliberate exceptions are `SnapClip.tsx` and `app/lib/command.tsx`, which
  reads command failures off the base SDK's `error` event. Both are
  model-agnostic. For `SnapClip.tsx`, recording is model-agnostic and
  the typed packages re-export `requestClip` and `downloadClipAsFile` but none
  of `ClipPlayer`, `ClipDownloadButton`, or `RecordingError`. The test for
  anything else: if it needs this model's events, messages, or commands, it
  belongs on the typed package.
- **A template may run as more than one part.** The standard assumes one
  Next.js app, and `fast-h3-livestream` is the deliberate exception: a Python
  streamer beside a Next.js viewer, with no root manifest. The CLI detects that
  (no root `package.json`), skips the install, and points at the README instead,
  so such a template owns its own setup instructions per part. Everything above
  that is about the client — auth, awaited replies, the typed package — still
  applies to whichever part talks to Reactor.
- **`templates/links.json` holds a template's public links.** The CLI prints
  its `docs` and `modelPage` URLs after a scaffold, and falls back to the
  quickstart for a template with no entry. Add an entry only once both pages
  are live. Links must stay on Reactor-owned hosts: never print a community
  invite, because an expired invite still answers 200. `pnpm check:links
--offline` runs in CI; the Links workflow requests every URL on pull
  requests and weekly.
- **Templates keep their own design system.** Copies of a shared component are
  expected to differ in styling; they must not differ in behaviour.

## Docs regions

The tutorials on docs.reactor.inc copy code out of the templates. The docs find
each sample by file and region name, between two marker lines written in the
file's own comment style:

```tsx
// docs:start token-route
export async function POST() { ... }
// docs:end token-route
```

In JSX children, where `//` is text, write `{/* docs:start name */}` and
`{/* docs:end name */}`. In `.py`, `.sh`, `.toml` and `.yml` files, use `#`.

- **A region name is a contract with the docs.** Renaming, deleting or moving a
  region to another file breaks the docs page that reads it. Change one only
  together with that page, and say so in the PR.
- **Editing the code inside a region is fine.** The docs pick up the change
  the next time they move to a newer release.
- The docs read the templates at a released tag, so a broken region shows up
  only after a release. `pnpm check:docs-regions` checks the markers, and
  `pnpm test:scripts` runs its tests. Both run in CI. The check cannot tell
  that a region was deleted or renamed: a clean pair of changes passes.

## Verifying a change

```bash
# the CLI
pnpm install && pnpm build && pnpm test && pnpm format:check
pnpm test:scripts && pnpm check:docs-regions && pnpm check:links

# a template (tsc --noEmit runs inside next build)
cd templates/<model> && pnpm install && pnpm build
```

Static checks miss the things these templates exist to demonstrate, so also run
the app: connect, drive it, disconnect mid-run and reconnect to confirm no stale
snapshot survives, unset `REACTOR_API_KEY` and confirm the setup landing renders
instead of a 500, and take a clip through to a saved file.
