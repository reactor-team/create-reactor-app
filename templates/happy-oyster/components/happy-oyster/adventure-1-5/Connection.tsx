"use client";

import { useState } from "react";
import { useSessionError } from "@/app/lib/command";
import { fetchToken, prepareToken } from "@/lib/reactor-auth";
import { ConnectionPanel } from "../ConnectionPanel";
import { useAdventure15Session } from "./Adventure15Session";

// Connecting here is optional: picking a world connects on the way.
export function Connection() {
  const { status, connect, exit } = useAdventure15Session();
  const sessionError = useSessionError();
  const [failure, setFailure] = useState<string | null>(null);
  const idle = status === "disconnected";

  async function toggle() {
    setFailure(null);
    try {
      if (!idle) return await exit();
      await prepareToken();
      await connect(fetchToken);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <ConnectionPanel
      state={
        idle ? "disconnected" : status === "ready" ? "connected" : "connecting"
      }
      buttonLabel={!idle && status !== "ready" ? "Cancel" : undefined}
      onToggle={() => void toggle()}
      error={failure ?? sessionError?.message}
    />
  );
}
