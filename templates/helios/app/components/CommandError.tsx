"use client";

import { useCommand } from "../lib/command";

// The latest refused command and the model's reason — for example,
// `start` before any prompt has been set. Every command in this app goes
// through `run()` (lib/command.tsx), which reads the refusal off the call
// or off the `command_error` Helios broadcasts for it. Without this component those failures are silent: the
// user clicks a button and nothing happens.
//
// The next command that succeeds clears it.
export function CommandError() {
  // docs:start command-error
  const { refusal, dismiss } = useCommand();

  if (!refusal) return null;

  return (
    <div className="rounded-lg border border-red-900/50 bg-red-950/20 p-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider text-red-500">
          {refusal.command} {refusal.byModel ? "refused" : "failed"}
        </span>
        <button
          onClick={dismiss}
          className="text-xs text-red-400/70 hover:text-red-200"
          title="Dismiss"
        >
          ✕
        </button>
      </div>
      <p className="mt-1 text-sm text-red-300">{refusal.reason}</p>
    </div>
  );
  // docs:end command-error
}
