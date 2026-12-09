"use client";

import { useEffect, useState } from "react";
import { useCommand } from "../lib/command";
import { useSession } from "../lib/session";

// Two kinds of failure land here.
//
// A refused command: the model said no to a command this page sent. It is
// read by `run()` in lib/command.tsx, from the call or from the
// `command_error` the model broadcasts while the call is in flight (this
// model refuses that way, and the call itself succeeds). It carries the
// model's stable `code` and its reason.
//
// A failure after the model accepted the command: the avatar could not be
// built, or a call that started broke later. No call is waiting for that, so
// the model reports it in `session_state`: the phase moves to `failed` (a
// failed avatar returns to `idle` with `avatar_status: "failed"`), and
// `last_error` says why. `origin` says whose fault it is: `request` (the
// input), `state` (the wrong phase), `upstream` (the generation service),
// `platform` (Reactor). Quote `trace_id` when reporting an upstream or
// platform failure.
const ORIGIN: Record<string, string> = {
  request: "Invalid input",
  state: "Not allowed right now",
  upstream: "Generation service",
  platform: "Reactor",
};

interface Failure {
  command: string;
  code: string;
  reason: string;
  origin: string;
  retryable: boolean;
  traceID: string | null;
}

// `last_error` is typed as a plain object; its fields are the documented
// `command_error` payload.
function failureOf(error: Record<string, unknown> | null): Failure | null {
  if (!error) return null;
  const text = (key: string) =>
    typeof error[key] === "string" ? (error[key] as string) : "";
  return {
    command: text("command") || "session",
    code: text("code"),
    reason: text("reason"),
    origin: text("origin"),
    retryable: error.retryable === true,
    traceID: text("trace_id") || null,
  };
}

export function CommandError() {
  const { status, phase, snapshot } = useSession();
  const { refusal, dismiss } = useCommand();
  const [dismissed, setDismissed] = useState<string | null>(null);

  // Clear a refusal when a new attempt begins. Not on any phase change: a
  // phase that moves to `failed` brings its own reason. Not on every snapshot
  // either: they arrive every second during a call.
  useEffect(() => {
    if (phase === "preparing_avatar" || phase === "starting") dismiss();
  }, [phase, dismiss]);
  useEffect(() => {
    if (status !== "ready") dismiss();
  }, [status, dismiss]);

  const failed = phase === "failed" || snapshot?.avatar_status === "failed";
  const failure = failed ? failureOf(snapshot?.last_error ?? null) : null;
  const failureKey = failure
    ? `${failure.command}|${failure.code}|${failure.traceID}|${failure.reason}`
    : null;

  if (refusal) {
    return (
      <Banner
        title={`${refusal.command} · ${refusal.code}`}
        reason={refusal.reason}
        onDismiss={dismiss}
      />
    );
  }
  if (!failure || failureKey === dismissed) return null;
  return (
    <Banner
      title={`${failure.command} · ${failure.code}`}
      detail={`${ORIGIN[failure.origin] ?? failure.origin}${
        failure.retryable ? " · retry later" : ""
      }`}
      reason={failure.reason}
      traceID={failure.traceID}
      onDismiss={() => setDismissed(failureKey)}
    />
  );
}

function Banner({
  title,
  detail,
  reason,
  traceID,
  onDismiss,
}: {
  title: string;
  detail?: string;
  reason: string;
  traceID?: string | null;
  onDismiss: () => void;
}) {
  return (
    <div className="rounded-xl border border-red-900/60 bg-red-950/40 p-3 text-xs text-red-300">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono">{title}</span>
        <span className="flex items-center gap-2 text-red-400/70">
          {detail}
          <button
            onClick={onDismiss}
            aria-label="Dismiss"
            className="text-red-300/70 hover:text-red-200"
          >
            ×
          </button>
        </span>
      </div>
      <p className="mt-1">{reason}</p>
      {traceID && (
        <p className="mt-1 font-mono text-[10px] text-red-400/60">
          trace {traceID}
        </p>
      )}
    </div>
  );
}
