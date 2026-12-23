"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { XmaxX22MainVideoView } from "@reactor-models/xmax-x2-2";
import type { Look } from "@/app/lib/looks";
import type { OpenSource } from "@/app/lib/source";
import type { XmaxX22UiState } from "@/app/lib/types";
import type { Editor } from "./useEditor";
import { DragHint } from "./DragHint";
import { PointerOverlay } from "./PointerOverlay";
import { Button, cn, FOCUS_RING } from "./ui";

const INSET =
  "absolute top-2 right-2 z-20 aspect-video w-1/3 overflow-hidden rounded-md border border-white/40 lg:top-auto lg:right-4 lg:bottom-4 lg:w-1/4";

const LINE: Record<Look["group"], string> = {
  wear: "See it on you, live.",
  become: "It moves as you move.",
  drag: "Press the picture and drag. It comes to life.",
  own: "Your source, with your edit.",
};

const START: Record<Look["source"]["kind"], string> = {
  camera: "Start with your camera",
  clip: "Start with this clip",
  image: "Start dragging",
};

// The stage shows one picture at a time:
//   - before a session: the look, and the button that starts it;
//   - while it starts: the source, full size;
//   - live: the edited video, with the source as an inset. Hold the inset to
//     swap the two and compare.
export function Stage({ ui, editor }: { ui: XmaxX22UiState; editor: Editor }) {
  const { look, pending, active, source, notice, running } = editor;
  const [comparing, setComparing] = useState(false);
  const [dragged, setDragged] = useState(false);

  const live = running && ui.generating;
  const swapped = live && comparing;
  // People expect to see themselves in a mirror. Everything else is shown as is.
  const mirror = source?.from.kind === "camera";
  const flip = mirror && "-scale-x-100";

  useEffect(() => {
    if (!live) setComparing(false);
  }, [live]);
  useEffect(() => setDragged(false), [look.id, live]);

  // The box has the shape of the output, so a position on it is a position on
  // the output frame. It takes the largest size that fits the stage.
  const aspect = ui.width && ui.height ? ui.width / ui.height : 16 / 9;

  return (
    <section
      style={{ "--aspect": aspect } as CSSProperties}
      className="relative flex items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-black [container-type:size] max-lg:aspect-(--aspect) max-lg:max-h-[60vh] max-lg:w-full lg:min-h-0 lg:flex-1"
    >
      <div
        className="relative aspect-(--aspect) overflow-hidden"
        style={{ width: `min(100cqw, 100cqh * ${aspect})` }}
      >
        {!live && !source && <Poster look={look} />}

        {running && (
          <div
            data-testid="output"
            className={cn(
              swapped ? INSET : "absolute inset-0",
              flip,
              !live && "opacity-0"
            )}
          >
            <XmaxX22MainVideoView
              videoObjectFit="cover"
              className="h-full w-full"
            />
          </div>
        )}
        {source && (
          <SourceVideo
            source={source}
            className={cn(
              live && !swapped ? INSET : "absolute inset-0 size-full",
              flip
            )}
          />
        )}

        {live && source && !comparing && (
          <PointerOverlay
            sourceTrack={source.track}
            mirror={mirror}
            onDrag={() => setDragged(true)}
          />
        )}
        {look.path && !dragged && !comparing && (live || !running) && (
          <DragHint path={look.path} />
        )}
        {live && !look.path && !dragged && !comparing && (
          <Caption className="bottom-2 left-2">Drag anything to move it</Caption>
        )}
        {live && (
          <CompareButton comparing={comparing} onCompare={setComparing} />
        )}
      </div>

      {!running && (
        <div className="absolute inset-x-0 bottom-0 z-30 flex flex-wrap items-end justify-between gap-3 bg-gradient-to-t from-black/90 to-transparent p-3 pt-12 lg:p-6 lg:pt-20">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white lg:text-2xl">
              {look.title}
            </h2>
            <p
              role={notice ? "alert" : undefined}
              className={cn(
                "text-xs lg:text-sm",
                notice ? "text-red-300" : "text-zinc-300"
              )}
            >
              {notice ?? LINE[look.group]}
            </p>
          </div>
          <Button onClick={() => editor.start(look)} className="lg:min-h-11 lg:px-5">
            {START[look.source.kind]}
          </Button>
        </div>
      )}
      {running && (pending || !live || notice) && (
        <Caption className="top-2 left-2 z-30" status>
          {pending
            ? active
              ? `Switching to ${pending.title}…`
              : source
                ? `Starting ${pending.title}…`
                : pending.source.kind === "camera"
                  ? "Starting your camera…"
                  : "Opening your source…"
            : (notice ?? "Waiting for the first frame…")}
        </Caption>
      )}
    </section>
  );
}

function Caption({
  className,
  status = false,
  children,
}: {
  className: string;
  status?: boolean;
  children: string;
}) {
  return (
    <span
      role={status ? "status" : undefined}
      className={cn(
        "pointer-events-none absolute max-w-[60%] rounded bg-black/70 px-2 py-1 text-xs text-zinc-100",
        className
      )}
    >
      {children}
    </span>
  );
}

function Poster({ look }: { look: Look }) {
  if (look.source.kind === "clip")
    return (
      <video
        key={look.source.url}
        src={look.source.url}
        autoPlay
        loop
        muted
        playsInline
        className="absolute inset-0 size-full object-cover"
      />
    );
  const url = look.poster ?? look.reference;
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className="absolute inset-0 size-full object-cover"
    />
  );
}

function SourceVideo({
  source,
  className,
}: {
  source: OpenSource;
  className: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = source.stream;
  }, [source]);
  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      className={cn("bg-black object-cover", className)}
    />
  );
}

// Lies over the inset. Hold it, or hold Space or Enter, to compare.
function CompareButton({
  comparing,
  onCompare,
}: {
  comparing: boolean;
  onCompare: (held: boolean) => void;
}) {
  const isPress = (key: string) => key === " " || key === "Enter";
  return (
    <button
      type="button"
      aria-pressed={comparing}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onCompare(true);
      }}
      onPointerUp={() => onCompare(false)}
      onPointerCancel={() => onCompare(false)}
      onKeyDown={(event) => {
        if (!isPress(event.key)) return;
        event.preventDefault();
        onCompare(true);
      }}
      onKeyUp={(event) => {
        if (isPress(event.key)) onCompare(false);
      }}
      onBlur={() => onCompare(false)}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(INSET, "touch-none select-none", FOCUS_RING)}
    >
      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white/90">
        {comparing ? "Edited" : "Hold to compare"}
      </span>
    </button>
  );
}
