"use client";

// Featured worlds as sidebar quick-prompts (the "Try a prompt" pattern the
// other Reactor templates use), for the open tab's experience only. Each tile
// resolves to a WorldIntent: attach when the world has a pinned pre-built id
// (instant), otherwise create from its prompt (~30s build).

import type { HappyOysterMode } from "@reactor-models/happy-oyster";
import { ExampleTile } from "./ExampleTile";
import {
  FEATURED_WORLDS,
  loadWorldImage,
  modeName,
  type FeaturedWorld,
  type WorldIntent,
} from "@/lib/worlds";
import { SectionLabel } from "./ui";

export function Gallery({
  mode,
  onIntent,
}: {
  mode: HappyOysterMode;
  onIntent: (intent: WorldIntent) => void;
}) {
  const worlds = FEATURED_WORLDS.filter(
    (world) => modeName(world.mode) === mode
  );
  if (worlds.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <SectionLabel>Example worlds</SectionLabel>
      <div className="grid grid-cols-2 gap-1.5">
        {worlds.map((world) => (
          <WorldTile key={world.key} world={world} onIntent={onIntent} />
        ))}
      </div>
    </div>
  );
}

function WorldTile({
  world,
  onIntent,
}: {
  world: FeaturedWorld;
  onIntent: (intent: WorldIntent) => void;
}) {
  // An Adventure 1.0 world needs a starting image, so its picture goes along. If it
  // cannot load, the model's own refusal says what is missing.
  const create = async () => {
    const firstFrameImage =
      world.mode === 1
        ? await loadWorldImage(world).catch(() => undefined)
        : undefined;
    onIntent({
      kind: "create",
      mode: modeName(world.mode),
      params: { prompt: world.prompt, firstFrameImage },
      title: world.title,
    });
  };
  return (
    <ExampleTile
      title={world.title}
      description={world.prompt}
      image={world.image}
      gradient={world.gradient}
      onClick={() =>
        world.encryptedWorldId
          ? onIntent({
              kind: "attach",
              mode: modeName(world.mode),
              encryptedWorldId: world.encryptedWorldId,
              title: world.title,
            })
          : void create()
      }
    >
      {world.encryptedWorldId && (
        <span className="relative font-mono text-[9px] uppercase tracking-tight text-white/60">
          instant
        </span>
      )}
    </ExampleTile>
  );
}
