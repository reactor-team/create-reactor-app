"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useXmaxX22 } from "@reactor-models/xmax-x2-2";
import { useCommand } from "@/app/lib/command";
import { mirrored, type Point } from "@/app/lib/looks";

const MAX_POINTS = 8;
const TRAIL_LENGTH = 18;
const emptyWindow = (): Point[][] => [[], [], [], []];

// Drag anything on the output, with one mouse or up to eight fingers.
//
// The model wants the positions of its last four frames, oldest first. Pointer
// events do not come at the frame rate, so this samples the pointers on the
// source video's own clock and keeps a window of the last four samples. Four
// empty lists end the drag.
//
// The overlay covers the video exactly (see Stage), so a position on it is a
// position on the output frame.
export function PointerOverlay({
  sourceTrack,
  mirror,
  onDrag,
}: {
  sourceTrack: MediaStreamTrack;
  /** The output is shown mirrored, so flip the points back. */
  mirror: boolean;
  onDrag: () => void;
}) {
  const { setPointers } = useXmaxX22();
  const { run } = useCommand();
  const points = useRef(new Map<number, Point>());
  const frames = useRef(emptyWindow());
  // Newest position first, for each pressed pointer.
  const [trails, setTrails] = useState(new Map<number, Point[]>());

  // `run()` needs one `set_pointers` call in flight at a time to tell whose
  // refusal is whose. A window that comes up while a send is pending is
  // skipped, and the next frame sends a newer one. The end of a drag is never
  // skipped: it waits for the pending send.
  const busy = useRef(false);
  const endDue = useRef(false);
  const send = async (ending = false) => {
    if (busy.current) {
      if (ending) endDue.current = true;
      return;
    }
    busy.current = true;
    const window = ending ? emptyWindow() : frames.current;
    try {
      await run("set_pointers", () =>
        setPointers({
          frames: mirror ? window.map((each) => each.map(mirrored)) : window,
        })
      );
    } finally {
      busy.current = false;
    }
    if (!endDue.current) return;
    endDue.current = false;
    // Pressed again while waiting: the new drag's windows take over.
    if (points.current.size === 0) void sendRef.current(true);
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([sourceTrack]);
    let callback = 0;
    const onFrame = () => {
      callback = video.requestVideoFrameCallback(onFrame);
      if (points.current.size === 0) return;
      frames.current = [
        ...frames.current.slice(1),
        [...points.current.values()],
      ];
      void sendRef.current();
    };
    callback = video.requestVideoFrameCallback(onFrame);
    void video.play().catch(() => {});
    return () => {
      video.cancelVideoFrameCallback(callback);
      video.srcObject = null; // the track belongs to the source; don't stop it
      if (points.current.size === 0) return;
      points.current.clear();
      frames.current = emptyWindow();
      void sendRef.current(true);
    };
  }, [sourceTrack]);

  function follow(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    const point = {
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    };
    points.current.set(event.pointerId, point);
    setTrails((current) => {
      const trail = current.get(event.pointerId) ?? [];
      return new Map(current).set(
        event.pointerId,
        [point, ...trail].slice(0, TRAIL_LENGTH)
      );
    });
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    if (!points.current.delete(event.pointerId)) return;
    setTrails((current) => {
      const rest = new Map(current);
      rest.delete(event.pointerId);
      return rest;
    });
    if (points.current.size > 0) return;
    frames.current = emptyWindow();
    void send(true);
  }

  return (
    <div
      data-testid="pointer-overlay"
      aria-label="Drag the edited video"
      onPointerDown={(event) => {
        if (points.current.size >= MAX_POINTS) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        follow(event);
        onDrag();
      }}
      onPointerMove={(event) => {
        if (points.current.has(event.pointerId)) follow(event);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      className="absolute inset-0 cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
    >
      {[...trails].map(([id, trail]) => (
        <DragTrail key={id} trail={trail} />
      ))}
    </div>
  );
}

// A gold line that thins and fades toward its oldest position.
function DragTrail({ trail }: { trail: Point[] }) {
  const [head] = trail;
  return (
    <>
      <svg
        aria-hidden
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full"
      >
        {trail.slice(1).map((point, index) => {
          const left = 1 - index / trail.length;
          return (
            <line
              key={index}
              x1={trail[index].x}
              y1={trail[index].y}
              x2={point.x}
              y2={point.y}
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
              strokeWidth={6 * left}
              strokeOpacity={left}
              className="stroke-brand"
            />
          );
        })}
      </svg>
      <span
        className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand/60 shadow-md"
        style={{ left: `${head.x * 100}%`, top: `${head.y * 100}%` }}
      />
    </>
  );
}
