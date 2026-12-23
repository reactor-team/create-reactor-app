"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReactor } from "@reactor-team/js-sdk";
import { useXmaxX22 } from "@reactor-models/xmax-x2-2";
import { useCommand } from "@/app/lib/command";
import { diagnosticMessage, type DiagnosticReporter } from "@/app/lib/errors";
import { LOOKS, needsReset, promptFor, sameSource, type Look } from "@/app/lib/looks";
import { openSource, type OpenSource } from "@/app/lib/source";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fileFrom(url: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Couldn't load the reference image.");
  const blob = await response.blob();
  return new File([blob], "reference", { type: blob.type });
}

// Runs one look at a time. This hook is the only code that opens a source,
// publishes to `source`, or sends `set_reference_image`, `set_prompt` and
// `reset`, so their order is all in `apply()` below.
//
// Presses are queued. The newest one wins: an older one notices that it is
// stale at its next step and stops there.
export function useEditor(reportError: DiagnosticReporter) {
  const {
    status,
    connect,
    disconnect,
    publish,
    unpublish,
    uploadFile,
    setPrompt,
    setReferenceImage,
    reset,
  } = useXmaxX22();
  const reactor = useReactor((s) => s.internal.reactor);
  const { run, dismiss } = useCommand();

  const [look, setLook] = useState<Look>(LOOKS[0]); // on the stage
  const [pending, setPending] = useState<Look | null>(null); // being applied
  const [active, setActive] = useState<Look | null>(null); // the model's edit
  const [source, setSource] = useState<OpenSource | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // What is true on the wire, readable between two awaits.
  const wire = useRef<{
    source: OpenSource | null;
    published: MediaStreamTrack | null;
    look: Look | null;
    resetDue: boolean;
  }>({ source: null, published: null, look: null, resetDue: false });
  const turn = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const clear = useCallback(() => {
    turn.current += 1; // whatever is running is now stale
    wire.current.source?.close();
    wire.current = {
      source: null,
      published: null,
      look: null,
      resetDue: false,
    };
    setSource(null);
    setPending(null);
    setActive(null);
  }, []);

  const stop = useCallback(() => {
    clear();
    const ended = disconnect().catch((error) =>
      reportError(error, "disconnect")
    );
    // The next start waits for the old session to be gone.
    queue.current = Promise.all([queue.current, ended]);
    return ended;
  }, [clear, disconnect, reportError]);

  async function apply(next: Look, stale: () => boolean) {
    const now = wire.current;

    // 1. Open the source first: a blocked camera then costs no session.
    let opened = now.source;
    if (!opened || !sameSource(opened.from, next.source)) {
      opened = await openSource(next.source);
      if (stale()) return opened.close();
    }
    if (needsReset(now.look, next)) now.resetDue = true;
    const replaced = now.source === opened ? null : now.source;
    now.source = opened;
    setSource(opened);

    // 2. Connect. This resolves when the session is ready for commands.
    if (reactor.getStatus() === "disconnected") await connect();
    if (stale()) return replaced?.close();

    // 3. Publish. When it takes over from another source, give the last
    //    frames of the old one time to pass, so the reset below drops them.
    if (now.published !== opened.track) {
      const takesOver = now.published !== null;
      if (takesOver) {
        now.look = null;
        now.resetDue = true;
        await unpublish("source");
      }
      await publish("source", opened.track);
      now.published = opened.track;
      if (takesOver) await pause(1000);
    }
    replaced?.close();
    if (stale()) return;

    // 4. Clear the last edit, where it can't change in place.
    if (now.resetDue) {
      now.look = null;
      setActive(null);
      const cleared = await run("reset", reset, { expectsReply: false });
      if (!cleared.ok) throw new Error(cleared.refusal.reason);
      now.resetDue = false;
      if (stale()) return;
    }

    // 5. The reference goes before the prompt that mentions it.
    if (next.reference && now.look?.reference !== next.reference) {
      const file = await fileFrom(next.reference);
      const uploaded = await uploadFile(file, { name: file.name });
      if (stale()) return;
      const accepted = await run("set_reference_image", () =>
        setReferenceImage({ reference_image: uploaded })
      );
      if (!accepted.ok) throw new Error(accepted.refusal.reason);
      now.look = next;
      if (stale()) return;
    }

    // 6. The prompt starts the run, or changes it from the next block.
    const prompted = await run("set_prompt", () =>
      setPrompt({ prompt: promptFor(next) })
    );
    if (!prompted.ok) throw new Error(prompted.refusal.reason);
    now.look = next;
    if (stale()) return;
    setActive(next);
    setPending(null);
  }

  /** Runs a look: starts a session, or changes the edit of the running one. */
  function start(next: Look) {
    turn.current += 1;
    const mine = turn.current;
    const stale = () => mine !== turn.current;
    setLook(next);
    setPending(next);
    setNotice(null);
    dismiss();

    queue.current = queue.current.then(async () => {
      if (stale()) return;
      const before = wire.current.look;
      try {
        await apply(next, stale);
      } catch (error) {
        if (stale()) return;
        reportError(error, "start");
        setNotice(diagnosticMessage(error));
        if (before && wire.current.look === before) {
          // The running edit was not touched, so keep it.
          setLook(before);
          setPending(null);
        } else {
          void stop();
        }
      }
    });
  }

  /** Puts a ready-made look on the stage. During a session, also applies it. */
  function pick(next: Look) {
    if (pending || active) {
      if (pending || active?.id !== next.id) start(next);
      return;
    }
    setLook(next);
    setNotice(null);
  }

  // The session ended without `stop()`: a dropped connection, or a time limit.
  useEffect(() => {
    if (status !== "disconnected" || !wire.current.published) return;
    clear();
    setNotice("The session ended.");
  }, [status, clear]);

  useEffect(() => () => wire.current.source?.close(), []);

  return {
    look,
    pending,
    active,
    source,
    notice,
    running: pending !== null || active !== null,
    start,
    pick,
    stop,
    /** Changes the look on the stage without applying it. */
    show: setLook,
  };
}

export type Editor = ReturnType<typeof useEditor>;
