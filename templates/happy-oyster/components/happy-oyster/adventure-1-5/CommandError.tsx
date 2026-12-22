"use client";

import { useCommand, useSessionError } from "@/app/lib/command";
import { useAdventure15Session } from "./Adventure15Session";

// Why the last thing did not happen. Three sources, because the model has two
// ways to fail and the app has one: a refused command fails its own call
// (app/lib/command.tsx), a world build or a travel that fails sets
// `session_state.last_error`, and a step can fail before it reaches the model.
export function CommandError() {
  const { refusal } = useCommand();
  const { snapshot, error } = useAdventure15Session();
  const sessionError = useSessionError();
  const problem = refusal ?? snapshot?.last_error;
  // The connection panel already shows a failed connection.
  const reason =
    problem?.reason ?? (error === sessionError?.message ? null : error);
  if (!reason) return null;
  return (
    <div
      role="alert"
      className="flex flex-col gap-1 rounded-xl border border-red-400/20 bg-red-500/[0.06] p-3 text-xs leading-relaxed text-red-300/90"
    >
      <p className="break-words">{reason}</p>
      {problem && (
        <p className="font-mono text-[10px] text-red-300/60">{problem.code}</p>
      )}
    </div>
  );
}
