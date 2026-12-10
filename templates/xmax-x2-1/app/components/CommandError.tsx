"use client";

import { useCommand } from "@/app/lib/command";
import { cn, EYEBROW, FOCUS_RING, PANEL } from "./ui";

// The latest refused command and the model's reason: an image that does not
// decode (`invalid_image`), a malformed pointer window (`invalid_points`).
// Every command in this app goes through `run()` (lib/command.tsx), which
// reads the refusal off the call that was refused. The next command that
// succeeds clears it.
export function CommandError() {
  const { refusal, dismiss } = useCommand();
  if (!refusal) return null;
  return (
    <div
      className={cn(PANEL, "border-red-900/50 bg-red-950/20 p-3")}
      role="alert"
    >
      <div className="flex items-start justify-between gap-2">
        <span className={cn(EYEBROW, "text-red-500")}>
          {refusal.command} {refusal.byModel ? "refused" : "failed"} ·{" "}
          {refusal.code}
        </span>
        <button
          type="button"
          aria-label="Dismiss error"
          onClick={dismiss}
          className={cn(
            "rounded text-red-400/60 transition hover:text-red-300",
            FOCUS_RING
          )}
        >
          ✕
        </button>
      </div>
      <p className="mt-1 text-sm text-red-300">{refusal.reason}</p>
    </div>
  );
}
