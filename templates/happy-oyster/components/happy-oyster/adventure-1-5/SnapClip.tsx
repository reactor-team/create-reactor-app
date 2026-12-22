"use client";

import { useState } from "react";
import {
  ClipDownloadButton,
  ClipPlayer,
  ReactorError,
  useReactor,
  type Clip,
} from "@reactor-team/js-sdk";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "../ui";
import { useAdventure15Session } from "./Adventure15Session";

// Captures the last seconds of the live travel, with its sound, and opens a
// preview with a download button.
//
// Adventure 1.5 is the only mode here whose sessions are recorded, so this
// panel lives with it. In the other modes `requestClip` has nothing to return.
//
// Recording is a base-SDK feature, the same for every recorded model, so the
// clip components come from @reactor-team/js-sdk and not from the model's
// package. They take the JWT resolver from the provider through context. A
// clip's URLs last a few minutes: the downloaded MP4 is what to keep.
export function SnapClip({
  durationSeconds = 10,
}: {
  durationSeconds?: number;
}) {
  const { snapshot } = useAdventure15Session();
  const requestClip = useReactor((s) => s.requestClip);
  const [clip, setClip] = useState<Clip | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Outside a travel the last seconds are a dark frame. An open preview stays
  // open when the travel ends.
  if (snapshot?.phase !== "live" && !clip) return null;

  async function snap() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setClip(await requestClip(durationSeconds));
    } catch (cause) {
      setError(
        cause instanceof ReactorError
          ? `${cause.code}: ${cause.message}`
          : cause instanceof Error
            ? cause.message
            : String(cause)
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <SectionLabel>Capture</SectionLabel>
      <Button variant="secondary" onClick={() => void snap()} disabled={busy}>
        {busy ? "Capturing…" : `Snap last ${durationSeconds}s`}
      </Button>
      {error && (
        <p role="alert" className="break-words text-xs text-red-300/90">
          {error}
        </p>
      )}
      {clip && (
        <div
          onClick={() => setClip(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            role="dialog"
            aria-label="Clip preview"
            onClick={(event) => event.stopPropagation()}
            className="flex w-full max-w-2xl flex-col gap-3 rounded-xl border border-white/10 bg-zinc-950 p-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <SectionLabel>Clip</SectionLabel>
              <Button variant="ghost" size="sm" onClick={() => setClip(null)}>
                Close
              </Button>
            </div>
            <ClipPlayer
              clip={clip}
              onError={(cause) => setError(cause.message)}
              className="w-full overflow-hidden rounded-md border border-white/[0.06]"
            />
            <div className="flex justify-end">
              <ClipDownloadButton
                clip={clip}
                filename={`happy-oyster-clip-${Math.floor(Date.now() / 1000)}.mp4`}
                onSuccess={() => setError(null)}
                onError={(cause) => setError(cause.message)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
