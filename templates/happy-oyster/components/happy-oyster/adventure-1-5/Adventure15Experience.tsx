"use client";

import { CommandProvider } from "@/app/lib/command";
import { fetchToken } from "@/lib/reactor-auth";
import { Adventure15Session } from "./Adventure15Session";
import { CommandError } from "./CommandError";
import { Connection } from "./Connection";
import { HappyOysterAdventure15Provider } from "@reactor-models/happy-oyster-adventure-1-5/react";
import { SnapClip } from "./SnapClip";
import { Stage } from "./Stage";
import { World } from "./World";

export function Adventure15Experience() {
  return (
    <HappyOysterAdventure15Provider
      jwtToken={fetchToken}
      connectOptions={{ autoConnect: false }}
      apiUrl={
        process.env.NEXT_PUBLIC_REACTOR_API_URL ?? "https://api.reactor.inc"
      }
    >
      <CommandProvider>
        <Adventure15Session>
          <main className="flex w-full min-h-0 flex-1 flex-col gap-4 p-4 max-lg:overflow-y-auto sm:p-6 lg:flex-row lg:gap-6">
            <aside className="order-2 flex w-full flex-col gap-4 lg:order-1 lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:pr-1">
              <Connection />
              <CommandError />
              <World />
              <SnapClip />
            </aside>
            <Stage />
          </main>
        </Adventure15Session>
      </CommandProvider>
    </HappyOysterAdventure15Provider>
  );
}
