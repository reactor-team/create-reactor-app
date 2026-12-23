"use client";

import type { Sample } from "@/app/lib/samples";
import { cn, FOCUS_RING } from "./ui";

// A slot for a local file, and a row of samples if there are any. `value` is the picked URL.
//
// Object URLs are not revoked: the running look may still need its file, for
// example to send the reference again after a reset. The browser frees them
// with the page.
export function FilePicker({
  kind,
  label,
  samples = [],
  value,
  onPick,
}: {
  kind: "image" | "video";
  label: string;
  samples?: readonly Sample[];
  value: string | null;
  onPick: (url: string) => void;
}) {
  const own = value !== null && !samples.some(({ url }) => url === value);
  const tile = (picked: boolean) =>
    cn(
      "aspect-square w-full overflow-hidden rounded-md border-2 transition",
      picked ? "border-brand" : "border-zinc-800 hover:border-zinc-500"
    );
  const media = (url: string) =>
    kind === "video" ? (
      <video
        src={url}
        muted
        playsInline
        preload="metadata"
        className="size-full object-cover"
      />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" className="size-full object-cover" />
    );

  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-2">
      <label
        className={cn(
          tile(own),
          "relative flex cursor-pointer items-center justify-center text-lg text-zinc-500 focus-within:ring-2 focus-within:ring-brand/60",
          !own && "border-dashed"
        )}
      >
        <input
          type="file"
          accept={`${kind}/*`}
          aria-label={`${label}: choose a file`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onPick(URL.createObjectURL(file));
            event.target.value = ""; // the same file can be picked again
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
        {own ? media(value) : "+"}
      </label>
      {samples.map((sample) => (
        <button
          key={sample.url}
          type="button"
          aria-label={`${label}: ${sample.label}`}
          aria-pressed={value === sample.url}
          title={sample.label}
          onClick={() => onPick(sample.url)}
          className={cn(tile(value === sample.url), FOCUS_RING)}
        >
          {media(sample.url)}
        </button>
      ))}
    </div>
  );
}
