import type { CSSProperties } from "react";
import type { Point } from "@/app/lib/looks";

const percent = (value: number) => `${value * 100}%`;

// Shows where to press and where to pull: a dot that travels a look's path.
// The movement is the `drag-hint` animation in globals.css.
export function DragHint({ path: [from, to] }: { path: [Point, Point] }) {
  return (
    <div
      aria-hidden
      data-testid="drag-hint"
      className="pointer-events-none absolute inset-0"
    >
      <svg
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        <line
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          vectorEffect="non-scaling-stroke"
          strokeWidth={2}
          strokeDasharray="2 8"
          strokeLinecap="round"
          className="stroke-white/80"
        />
      </svg>
      <span
        className="absolute size-7 -translate-x-1/2 -translate-y-1/2 animate-drag-hint rounded-full border-2 border-white bg-brand/60 shadow-md motion-reduce:animate-none"
        style={
          {
            left: percent(from.x),
            top: percent(from.y),
            "--to-left": percent(to.x),
            "--to-top": percent(to.y),
          } as CSSProperties
        }
      />
    </div>
  );
}
