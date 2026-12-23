"use client";

import { useState } from "react";
import { ownLook, promptFor, type Look, type SourceChoice } from "@/app/lib/looks";
import { SAMPLE_CLIPS, SAMPLE_IMAGES } from "@/app/lib/samples";
import { FilePicker } from "./FilePicker";
import { Button, Panel, SegmentedToggle, cn, EYEBROW } from "./ui";

type Kind = SourceChoice["kind"];

// Make your own look: a source, a prompt, and an optional reference image.
// Nothing is sent until the button is pressed, so a half-written prompt never
// reaches the running edit.
export function OwnLook({
  running,
  busy,
  onChange,
  onStart,
}: {
  running: boolean;
  busy: boolean;
  onChange: (look: Look) => void;
  onStart: (look: Look) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [reference, setReference] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("camera");
  const [clip, setClip] = useState(SAMPLE_CLIPS[0].url);
  const [image, setImage] = useState(SAMPLE_IMAGES[0].url);

  const draft = {
    prompt,
    reference,
    kind,
    clip,
    image,
  };
  const lookFrom = (from: typeof draft): Look => {
    const source: SourceChoice =
      from.kind === "camera"
        ? { kind: "camera" }
        : { kind: from.kind, url: from[from.kind] };
    return ownLook(from.prompt, from.reference, source);
  };
  // Shows each change on the stage before a session.
  const change = (part: Partial<typeof draft>) =>
    onChange(lookFrom({ ...draft, ...part }));
  const look = lookFrom(draft);

  return (
    <Panel label="Make your own look">
      <SegmentedToggle<Kind>
        aria-label="Source"
        value={kind}
        onChange={(next) => {
          setKind(next);
          change({ kind: next });
        }}
        options={[
          { value: "camera", label: "Camera" },
          { value: "clip", label: "Clip" },
          { value: "image", label: "Image" },
        ]}
      />
      {kind === "clip" && (
        <div className="mt-2">
          <FilePicker
            kind="video"
            label="Clip"
            samples={SAMPLE_CLIPS}
            value={clip}
            onPick={(url) => {
              setClip(url);
              change({ clip: url });
            }}
          />
        </div>
      )}
      {kind === "image" && (
        <div className="mt-2">
          <FilePicker
            kind="image"
            label="Image"
            samples={SAMPLE_IMAGES}
            value={image}
            onPick={(url) => {
              setImage(url);
              change({ image: url });
            }}
          />
        </div>
      )}

      <div className="mt-3 mb-1.5 flex h-4 items-center justify-between">
        <span className={EYEBROW}>Reference image (optional)</span>
        {reference && (
          <button
            type="button"
            onClick={() => {
              setReference(null);
              change({ reference: null });
            }}
            className="text-xs text-zinc-400 hover:text-zinc-200"
          >
            Remove
          </button>
        )}
      </div>
      <FilePicker
        kind="image"
        label="Reference image"
        value={reference}
        onPick={(url) => {
          setReference(url);
          change({ reference: url });
        }}
      />

      <label className={cn(EYEBROW, "mt-3 mb-1.5 block")} htmlFor="own-prompt">
        Prompt
      </label>
      {/* The placeholder is the prompt that is sent when the box is empty. */}
      <textarea
        id="own-prompt"
        value={prompt}
        onChange={(event) => {
          setPrompt(event.target.value);
          change({ prompt: event.target.value });
        }}
        placeholder={promptFor({ ...look, prompt: "" })}
        rows={5}
        maxLength={1000}
        className="w-full resize-none rounded-md border border-zinc-700 bg-zinc-900/40 px-3 py-2 text-base leading-relaxed text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-brand/60 lg:text-sm"
      />
      <Button
        disabled={busy}
        onClick={() => onStart(look)}
        className="mt-2 min-h-10 w-full"
      >
        {running ? "Apply changes" : "Start your look"}
      </Button>
    </Panel>
  );
}
