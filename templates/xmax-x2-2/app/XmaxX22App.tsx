"use client";

// XMAX X2.2 — REFERENCE FRONTEND
//
// XMAX X2.2 edits live video. It edits whatever arrives on the `source` track,
// steered by a prompt, an optional reference image, and drags on the output.
//
// The typed client comes from the `@reactor-models/xmax-x2-2` package:
//
//   <XmaxX22Provider jwtToken={fetchToken} />     — session lifecycle
//   useXmaxX22()                                  — status + typed commands
//   useXmaxX22StateUpdate((msg) => …)             — the model's snapshot
//   <XmaxX22MainVideoView />                      — the live output
//
// The order of a session (source, connect, publish, reference, prompt) is in
// components/useEditor.ts.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  XmaxX22Provider,
  useXmaxX22,
  useXmaxX22StateUpdate,
} from "@reactor-models/xmax-x2-2";
import { REACTOR_API_URL } from "@/app/lib/config";
import {
  CommandProvider,
  useSessionError,
} from "@/app/lib/command";
import {
  diagnosticReducer,
  INITIAL_DIAGNOSTICS,
  type DiagnosticReporter,
} from "@/app/lib/errors";
import { reduce } from "@/app/lib/state";
import { DEFAULT_UI_STATE } from "@/app/lib/types";
import { CommandError } from "./components/CommandError";
import { Header } from "./components/Header";
import { LookPicker } from "./components/LookPicker";
import { OwnLook } from "./components/OwnLook";
import { Stage } from "./components/Stage";
import { StatusBadge } from "./components/StatusBadge";
import { useEditor } from "./components/useEditor";

// JWT resolver passed to <XmaxX22Provider jwtToken>. js-sdk 3.x accepts a static
// string or a resolver; the SDK calls a resolver on every Reactor API request,
// which is what keeps uploads, clip manifests and ICE refreshes from 401ing
// once the token ages out.
//
// The token is memoized here, in module scope, until shortly before it expires,
// and the fetch is no-store so the browser HTTP cache stays out of it. A token
// is session-scoped: it may only operate the sessions it created, so every hop
// of a session has to present the same JWT. If a cache miss let the resolver
// mint a fresh token mid-session, the next upload or clip call would 403.
const TOKEN_REFRESH_SKEW_MS = 60_000;
let cachedToken: { jwt: string; expiresAtMs: number } | null = null;
let inflightToken: Promise<string> | null = null;

async function fetchToken(): Promise<string> {
  if (
    cachedToken &&
    Date.now() < cachedToken.expiresAtMs - TOKEN_REFRESH_SKEW_MS
  ) {
    return cachedToken.jwt;
  }
  // Coalesce the parallel hops the SDK fires at connect time into one mint.
  if (inflightToken) return inflightToken;
  inflightToken = (async () => {
    try {
      const r = await fetch("/api/reactor/token", { cache: "no-store" });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Token fetch failed: ${r.status}`);
      }
      const { jwt, expires_at } = (await r.json()) as {
        jwt: string;
        expires_at: number;
      };
      cachedToken = { jwt, expiresAtMs: expires_at * 1000 };
      return jwt;
    } finally {
      inflightToken = null;
    }
  })();
  return inflightToken;
}

// No `autoConnect`: a session bills while it is open, so it starts when the
// person presses the start button.
export function XmaxX22App() {
  return (
    <XmaxX22Provider
      apiUrl={REACTOR_API_URL}
      jwtToken={fetchToken}
      connectOptions={{ autoConnect: false }}
    >
      <CommandProvider>
        <Workspace />
      </CommandProvider>
    </XmaxX22Provider>
  );
}

function Workspace() {
  const { status, sessionId } = useXmaxX22();
  // The error history is for the session, the token and the transport. A
  // refused command is read off its own call and shown by <CommandError />;
  // `lastError` would mix the two, so this reads `useSessionError()`.
  const sessionError = useSessionError();
  const [diagnostics, dispatchDiagnostic] = useReducer(
    diagnosticReducer,
    INITIAL_DIAGNOSTICS
  );
  const lastSessionRef = useRef<string | undefined>(undefined);
  if (sessionId) lastSessionRef.current = sessionId;
  const recordedErrors = useRef(new WeakSet<object>());
  const reportError = useCallback<DiagnosticReporter>((error, operation) => {
    if (error && typeof error === "object") {
      if (recordedErrors.current.has(error)) return;
      recordedErrors.current.add(error);
    }
    dispatchDiagnostic({
      type: "error",
      error,
      operation,
      sessionId: lastSessionRef.current,
      at: Date.now(),
    });
  }, []);
  useEffect(() => {
    dispatchDiagnostic({ type: "session", sessionId });
  }, [sessionId]);
  useEffect(() => {
    if (sessionError) reportError(sessionError, "sdk");
  }, [sessionError, reportError]);

  const editor = useEditor(reportError);
  const { look, pending, running } = editor;

  const [ui, setUi] = useState(DEFAULT_UI_STATE);
  useXmaxX22StateUpdate((msg) => setUi((state) => reduce(state, msg)));
  // No snapshot arrives on disconnect, so clear the last one here.
  useEffect(() => {
    if (status === "disconnected") setUi(DEFAULT_UI_STATE);
  }, [status]);

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <Header />
      {/* The stage comes first, and on a phone it stays on top while the
          controls scroll beneath it. On a wide screen the row is reversed, so
          the controls sit on the left. */}
      <main className="flex flex-1 flex-col lg:min-h-0 lg:flex-row-reverse lg:gap-6 lg:p-6">
        <div className="flex flex-col gap-2 max-lg:sticky max-lg:top-0 max-lg:z-40 max-lg:bg-zinc-950 max-lg:p-4 max-lg:pb-2 lg:min-h-0 lg:min-w-0 lg:flex-1">
          <Stage ui={ui} editor={editor} />
          <p
            title={ui.prompt ?? undefined}
            className="line-clamp-2 min-h-8 text-xs text-zinc-500 max-lg:hidden"
          >
            {ui.prompt === null
              ? "The prompt the model is using shows here."
              : `${ui.width ?? "–"}×${ui.height ?? "–"} · ${ui.prompt || "(empty prompt)"}`}
          </p>
        </div>
        <aside className="flex w-full flex-col gap-4 p-4 pt-2 lg:w-80 lg:shrink-0 lg:min-h-0 lg:overflow-y-auto lg:p-0">
          <StatusBadge
            errors={diagnostics.entries}
            sessionId={diagnostics.sessionId}
            onStop={editor.stop}
            onClear={() => dispatchDiagnostic({ type: "clear" })}
          />
          <CommandError />
          <LookPicker
            selected={look.id}
            pending={pending?.id ?? null}
            onPick={editor.pick}
          />
          <OwnLook
            running={running}
            busy={pending !== null}
            onChange={(next) => {
              if (!running) editor.show(next);
            }}
            onStart={editor.start}
          />
        </aside>
      </main>
    </div>
  );
}
