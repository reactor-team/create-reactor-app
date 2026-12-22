"use client";

// The Adventure 1.5 control rail. What it offers tracks the snapshot:
//   no world           → example worlds, composer, attach by id
//   plan / building    → the world on its way, and Cancel
//   starting … ending  → the clock and the controls
//   between travels    → Travel again, or back to the worlds

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FEATURED_WORLDS, loadWorldImage } from "@/lib/worlds";
import { OptionGroup } from "../Composer";
import { ExampleTile } from "../ExampleTile";
import { SectionLabel, Spinner, WorldIdChip } from "../ui";
import { useAdventure15Session } from "./Adventure15Session";
import { Controls } from "./Controls";

const CARD =
  "flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4";
const FIELD =
  "w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 font-mono text-white/85 outline-none transition placeholder:text-white/25 focus:border-white/30 focus:ring-2 focus:ring-primary/20";

const MAX_IMAGE_BYTES = 30 * 1024 * 1024;

export function World() {
  const { snapshot, plan } = useAdventure15Session();
  const [browsing, setBrowsing] = useState(false);
  const phase = snapshot?.phase;
  // Picking the next world ends the browse.
  useEffect(() => {
    if (plan) setBrowsing(false);
  }, [plan]);

  if (phase === "starting" || phase === "live" || phase === "ending")
    return <TravelDeck />;
  if (plan || phase === "building") return <BuildingCard />;
  if (snapshot?.world_status === "ready" && !browsing)
    return <ReadyCard onBrowse={() => setBrowsing(true)} />;
  return (
    <>
      <Examples />
      <Compose />
      <AttachById />
    </>
  );
}

// ── picking a world ──────────────────────────────────────────────────────────

function Examples() {
  const { run } = useAdventure15Session();
  return (
    <div className={CARD}>
      <SectionLabel>Example worlds</SectionLabel>
      <div className="grid grid-cols-2 gap-1.5">
        {FEATURED_WORLDS.filter((world) => world.image).map((world) => (
          <ExampleTile
            key={world.key}
            title={world.title}
            description={world.prompt}
            image={world.image}
            gradient={world.gradient}
            onClick={() =>
              run({
                kind: "create",
                title: world.title,
                image: () => loadWorldImage(world),
                params: { prompt: world.prompt },
              })
            }
          />
        ))}
      </div>
    </div>
  );
}

function Compose() {
  const { run } = useAdventure15Session();
  const [prompt, setPrompt] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [perspective, setPerspective] = useState<
    "third_person" | "first_person"
  >("third_person");
  const [resolution, setResolution] = useState<"480p" | "720p">("480p");

  return (
    <div className={CARD}>
      <SectionLabel>Compose your own</SectionLabel>
      <textarea
        aria-label="World prompt"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        rows={4}
        maxLength={2000}
        placeholder="Describe the place, the time of day, the main character, and what is around them."
        className={`${FIELD} resize-none text-sm`}
      />
      <label className="flex cursor-pointer items-center justify-center rounded-md border border-dashed border-white/15 bg-black/20 px-3 py-2 text-xs text-white/40 transition hover:border-white/30 hover:text-white/70">
        <span className="min-w-0 truncate">
          {image ? image.name : "Choose an opening image"}
        </span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/heic,.heic"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (file.size > MAX_IMAGE_BYTES) {
              setImageError("That image is over the 30 MB limit.");
              return;
            }
            setImageError(null);
            setImage(file);
          }}
        />
      </label>
      {imageError && (
        <p className="text-[11px] text-red-300/90">{imageError}</p>
      )}
      <OptionGroup
        label="Perspective"
        value={perspective}
        onChange={setPerspective}
        options={[
          { value: "third_person", label: "Third-person" },
          { value: "first_person", label: "First-person" },
        ]}
      />
      <OptionGroup
        label="Resolution"
        value={resolution}
        onChange={setResolution}
        options={[
          { value: "480p", label: "480p" },
          { value: "720p", label: "720p" },
        ]}
      />
      <TravelLength />
      <Button
        disabled={!prompt.trim() || !image}
        onClick={() =>
          image &&
          run({
            kind: "create",
            title: "Your world",
            image: async () => image,
            params: { prompt: prompt.trim(), perspective, resolution },
          })
        }
      >
        Build world
      </Button>
      <p className="text-[11px] leading-relaxed text-white/30">
        The image sets how the world and its character look. It is cropped to
        16:9.
      </p>
    </div>
  );
}

function TravelLength() {
  const { travelSeconds, setTravelSeconds } = useAdventure15Session();
  return (
    <OptionGroup
      label="Travel length"
      value={String(travelSeconds)}
      onChange={(value) => setTravelSeconds(Number(value))}
      options={[60, 120, 300, 600].map((seconds) => ({
        value: String(seconds),
        label: `${seconds / 60} min`,
      }))}
    />
  );
}

function AttachById() {
  const { run } = useAdventure15Session();
  const [id, setId] = useState("");
  return (
    <div className={CARD}>
      <SectionLabel>Return to an existing world</SectionLabel>
      <p className="text-[11px] leading-relaxed text-white/30">
        Paste a <code>world_id</code> you saved from an Adventure 1.5 world to
        go back to it with no build wait. Adventure 1.0 ids belong to another
        model.
      </p>
      <div className="flex gap-1.5">
        <input
          aria-label="World ID"
          value={id}
          onChange={(event) => setId(event.target.value)}
          placeholder="world_id"
          className={`${FIELD} min-w-0 flex-1 text-xs`}
        />
        <Button
          disabled={!id.trim()}
          onClick={() =>
            run({ kind: "attach", title: "Attached world", worldId: id.trim() })
          }
        >
          Attach
        </Button>
      </div>
    </div>
  );
}

// ── the world on its way ─────────────────────────────────────────────────────

function BuildingCard() {
  const { plan, snapshot, exit } = useAdventure15Session();
  return (
    <div className={CARD}>
      <SectionLabel>Building world</SectionLabel>
      {plan && (
        <span className="text-sm font-medium text-white">{plan.title}</span>
      )}
      <div className="flex items-center gap-2.5 text-white/60" role="status">
        <Spinner />
        <span className="text-xs">
          {!snapshot
            ? "Connecting…"
            : snapshot.phase === "building"
              ? "Building the world, about 30 seconds…"
              : "Preparing…"}
        </span>
      </div>
      {snapshot?.phase === "building" && snapshot.world_id && (
        <WorldIdChip worldId={snapshot.world_id} />
      )}
      <Button variant="ghost" onClick={() => void exit()}>
        Cancel
      </Button>
    </div>
  );
}

// ── between travels ──────────────────────────────────────────────────────────

function ReadyCard({ onBrowse }: { onBrowse: () => void }) {
  const { snapshot, travel } = useAdventure15Session();
  const [starting, setStarting] = useState(false);
  return (
    <div className={CARD}>
      <SectionLabel>
        {snapshot?.end_reason ? "Travel ended" : "World ready"}
      </SectionLabel>
      {snapshot?.world_name && (
        <span className="text-sm font-medium text-white">
          {snapshot.world_name}
        </span>
      )}
      {snapshot?.world_id && <WorldIdChip worldId={snapshot.world_id} />}
      <TravelLength />
      <Button
        disabled={starting}
        onClick={() => {
          setStarting(true);
          void travel().finally(() => setStarting(false));
        }}
      >
        {snapshot?.end_reason ? "Travel again" : "Start travel"}
      </Button>
      <Button variant="ghost" onClick={onBrowse}>
        Back to worlds
      </Button>
    </div>
  );
}

// ── traveling ────────────────────────────────────────────────────────────────

function TravelDeck() {
  const { snapshot, end } = useAdventure15Session();
  const [ending, setEnding] = useState(false);
  if (!snapshot) return null;
  // The model sends the snapshot about once a second while live, so it is the
  // clock. The travel ends on its own at zero.
  const left = Math.max(
    0,
    Math.ceil((snapshot.max_seconds ?? 0) - snapshot.elapsed_seconds)
  );
  return (
    <>
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <span
          aria-label="Time left"
          className={`rounded px-2 py-0.5 font-mono text-sm font-medium tabular-nums ${
            left <= 10
              ? "bg-red-500/90 text-white"
              : "bg-primary/90 text-primary-foreground"
          }`}
        >
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
        <Button
          size="sm"
          variant="danger"
          disabled={ending || snapshot.phase !== "live"}
          onClick={() => {
            setEnding(true);
            void end().finally(() => setEnding(false));
          }}
        >
          End travel
        </Button>
      </div>
      {snapshot.phase === "live" && <Controls />}
    </>
  );
}
