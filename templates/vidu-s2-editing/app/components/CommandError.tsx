"use client";

import { useEffect, useState } from "react";
import { useCommand } from "../lib/command";
import {
  failureKey,
  failureOf,
  useSession,
  type Failure,
} from "../lib/session";

// Two kinds of failure land here.
//
// A refused command: the model said no to a command this page sent. It is
// read by `run()` in lib/command.tsx, from the call or from the
// `command_error` the model broadcasts while the call is in flight (this
// model refuses that way, and the call itself succeeds). It carries the
// model's stable `code` and its reason.
//
// A failure after the model accepted the command: the edit could not start
// or broke later, or a switch the editor could not apply. No call is waiting
// for that, so the model reports it in `session_state.last_error`. A failed
// edit moves the phase to `failed`; a failed switch leaves the edit running
// on the previous reference (lib/session.tsx detects it). `origin` says whose
// fault it is: `request` (the input), `state` (the wrong phase), `upstream`
// (the generation service), `platform` (Reactor). Quote `trace_id` when
// reporting an upstream or platform failure.
const ORIGIN: Record<string, string> = {
  request: "Invalid input",
  state: "Not allowed right now",
  upstream: "Generation service",
  platform: "Reactor",
};

export function CommandError() {
  const { status, phase, snapshot, switchFailure, dismissSwitchFailure } =
    useSession();
  const { refusal, dismiss } = useCommand();
  const [dismissed, setDismissed] = useState<string | null>(null);

  // Clear a refusal when a new attempt begins. Not on any phase change: a
  // phase that moves to `failed` brings its own reason. Not on every snapshot
  // either: they arrive every second during an edit. A refused
  // `switch_reference` does not end the edit, so it stays up until dismissed
  // or replaced.
  useEffect(() => {
    if (phase === "starting") dismiss();
  }, [phase, dismiss]);
  useEffect(() => {
    if (status !== "ready") dismiss();
  }, [status, dismiss]);

  if (refusal) {
    return (
      <Banner
        title={`${refusal.command} · ${refusal.code}`}
        reason={refusal.reason}
        onDismiss={dismiss}
      />
    );
  }
  if (switchFailure) {
    return (
      <FailureBanner failure={switchFailure} onDismiss={dismissSwitchFailure} />
    );
  }
  const failure =
    phase === "failed" ? failureOf(snapshot?.last_error ?? null) : null;
  const key = failureKey(failure);
  if (!failure || key === dismissed) return null;
  return (
    <FailureBanner failure={failure} onDismiss={() => setDismissed(key)} />
  );
}

function FailureBanner({
  failure,
  onDismiss,
}: {
  failure: Failure;
  onDismiss: () => void;
}) {
  return (
    <Banner
      title={`${failure.command} · ${failure.code}`}
      detail={`${ORIGIN[failure.origin] ?? failure.origin}${
        failure.retryable ? " · retry later" : ""
      }`}
      reason={failure.reason}
      traceID={failure.traceID}
      onDismiss={onDismiss}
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
