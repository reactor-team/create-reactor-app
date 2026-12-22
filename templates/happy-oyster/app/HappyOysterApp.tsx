"use client";

// The fixed shell: header on top, control sidebar beside the content screen —
// the layout every Reactor example uses, and it never changes shape. Nothing
// here navigates or goes full screen: useWorldSession() reduces the SDK's
// authoritative snapshot to one AppView (lib/view.ts) and the two regions
// switch what they show off it, so the page always mirrors the session's
// state machine.
//
// Adventure 1.5 comes first and is the one the app opens on.
//
// The experience mode is fixed for the life of a session (each mode is its own
// Reactor model), so the pending intent — and the mode it implies — is owned
// here, above the provider, and the provider is keyed on the mode: switching
// tabs remounts a fresh session. Each tab offers only its own worlds. Nothing
// connects until you hit Connect or pick a world.

import { useCallback, useState } from "react";
import type { HappyOysterMode } from "@reactor-models/happy-oyster";
import type { WorldIntent } from "@/lib/worlds";
import { Header } from "@/components/Header";
import { LiveClientProvider } from "@/components/happy-oyster/ho-client";
import { useWorldSession } from "@/components/happy-oyster/use-world-session";
import { Sidebar } from "@/components/happy-oyster/Sidebar";
import { Adventure15Experience } from "@/components/happy-oyster/adventure-1-5/Adventure15Experience";
import { AvatarExperience } from "@/components/happy-oyster/avatar/AvatarExperience";
import { Screen } from "@/components/happy-oyster/Screen";

type Experience = "adventure-1-5" | HappyOysterMode | "avatar";

const EXPERIENCES: { key: Experience; label: string }[] = [
  { key: "adventure-1-5", label: "Adventure 1.5" },
  { key: "adventure", label: "Adventure 1.0" },
  { key: "directing", label: "Directing" },
  { key: "avatar", label: "Acting" },
];

// The local runtime serves only Adventure 1.0 and Directing.
const LOCAL_RUNTIME = process.env.NEXT_PUBLIC_HO_LOCAL_RUNTIME === "1";

export function HappyOysterApp() {
  const [mode, setMode] = useState<Experience>(
    LOCAL_RUNTIME ? "adventure" : "adventure-1-5"
  );
  const [intent, setIntent] = useState<WorldIntent | null>(null);

  // Leaving an intent keeps the mode, so the next world in the same tab reuses
  // the session instead of remounting it.
  const clearIntent = useCallback(() => setIntent(null), []);

  return (
    <div className="flex h-dvh flex-col bg-zinc-950">
      <Header />
      <nav
        aria-label="Happy Oyster experience"
        className="flex shrink-0 gap-2 overflow-x-auto border-b border-zinc-800 px-4 py-3 sm:px-6"
      >
        {EXPERIENCES.map(({ key, label }) => (
          <button
            key={key}
            aria-pressed={mode === key}
            disabled={
              LOCAL_RUNTIME && (key === "adventure-1-5" || key === "avatar")
            }
            onClick={() => {
              if (mode === key) return;
              setIntent(null);
              setMode(key);
            }}
            className={`shrink-0 rounded-md px-4 py-2 text-sm transition disabled:opacity-40 ${mode === key ? "bg-primary text-primary-foreground" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {mode === "adventure-1-5" ? (
        <Adventure15Experience />
      ) : mode === "avatar" ? (
        <AvatarExperience />
      ) : (
        <LiveClientProvider mode={mode} key={mode}>
          <Shell
            mode={mode}
            intent={intent}
            onRun={setIntent}
            onClearIntent={clearIntent}
          />
        </LiveClientProvider>
      )}
    </div>
  );
}

function Shell({
  mode,
  intent,
  onRun,
  onClearIntent,
}: {
  mode: HappyOysterMode;
  intent: WorldIntent | null;
  onRun: (intent: WorldIntent) => void;
  onClearIntent: () => void;
}) {
  const session = useWorldSession({ intent, onRun, onClearIntent });
  return (
    <main className="flex w-full min-h-0 flex-1 flex-col gap-4 p-4 max-lg:overflow-y-auto sm:p-6 lg:flex-row lg:gap-6">
      <Sidebar session={session} mode={mode} />
      <Screen session={session} />
    </main>
  );
}
