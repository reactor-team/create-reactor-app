"use client";

import { Eyebrow, Spinner } from "../ui";
import { useAdventure15Session } from "./Adventure15Session";
import { HappyOysterAdventure15MainVideoView } from "@reactor-models/happy-oyster-adventure-1-5/react";

// The world's picture and sound. `main_video` is dark outside a travel, so the
// view stays mounted from connect and only shows while one is live.
export function Stage() {
  const { status, snapshot, plan } = useAdventure15Session();
  const phase = snapshot?.phase;
  const playing = phase === "live" || phase === "ending";
  const loading = !!plan || phase === "building" || phase === "starting";
  return (
    <section
      aria-label="Adventure 1.5 video"
      className={`relative order-1 aspect-video w-full overflow-hidden rounded-xl border lg:order-2 lg:aspect-auto lg:min-h-0 lg:min-w-0 lg:flex-1 ${
        playing || loading
          ? "border-white/[0.08] bg-black"
          : "border-white/10 bg-white/[0.03]"
      }`}
    >
      {status === "ready" && (
        <HappyOysterAdventure15MainVideoView
          audioTrack="main_audio"
          videoObjectFit="contain"
          muted={false}
          className={`absolute inset-0 h-full w-full object-contain ${playing ? "" : "invisible"}`}
        />
      )}
      {!playing && (loading || phase === "ended") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center text-sm text-white/60">
          {loading ? (
            <>
              <Spinner />
              {phase === "starting"
                ? "Starting the travel…"
                : "Building the world…"}
            </>
          ) : (
            <>
              <Eyebrow>Travel ended</Eyebrow>
              <p className="max-w-sm px-6 leading-relaxed text-white/50">
                The world stays. Travel it again, or save its id to come back in
                a later session.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
