"use client";

import { LOOKS, LOOK_GROUPS, type Look } from "@/app/lib/looks";
import { Panel, cn, FOCUS_RING } from "./ui";

// The ready-made looks. Before a session a press puts the look on the stage;
// during one it changes the running edit.
export function LookPicker({
  selected,
  pending,
  onPick,
}: {
  selected: string;
  /** The look being applied to the running session, if any. */
  pending: string | null;
  onPick: (look: Look) => void;
}) {
  return (
    <>
      {LOOK_GROUPS.map((group) => (
        <Panel key={group.id} label={group.label}>
          <div className="grid grid-cols-4 gap-2">
            {LOOKS.filter((look) => look.group === group.id).map((look) => (
              <button
                key={look.id}
                type="button"
                aria-pressed={selected === look.id}
                aria-busy={pending === look.id}
                onClick={() => onPick(look)}
                className={cn("group min-w-0 rounded-md", FOCUS_RING)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={look.poster ?? ""}
                  alt=""
                  className={cn(
                    "aspect-square w-full rounded-md border-2 object-cover transition",
                    selected === look.id
                      ? "border-brand"
                      : "border-zinc-800 group-hover:border-zinc-500",
                    pending === look.id && "animate-pulse"
                  )}
                />
                <span
                  className={cn(
                    "mt-1 block truncate text-[11px]",
                    selected === look.id ? "text-zinc-100" : "text-zinc-400"
                  )}
                >
                  {look.title}
                </span>
              </button>
            ))}
          </div>
        </Panel>
      ))}
    </>
  );
}
