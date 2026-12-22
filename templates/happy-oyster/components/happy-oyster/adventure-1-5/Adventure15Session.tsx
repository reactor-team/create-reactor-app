"use client";

// The session behind the Adventure 1.5 screens: the model's snapshot, and the
// walk from "picked a world" to "travelling it".
//
// Like use-world-session.ts, the walk is phase-driven. Each step reads the
// connection status and the snapshot, runs one call, and lets the next render
// pick the step after it:
//
//   disconnected            → connect()
//   ready, world not sent   → createWorld() | attachWorld()
//   world ready             → startTravel(), once
//
// A refused step ends the walk. <CommandError /> shows why.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useCommand } from "@/app/lib/command";
import { fetchToken, prepareToken } from "@/lib/reactor-auth";
import type {
  HappyOysterAdventure15CreateWorldParams,
  HappyOysterAdventure15SessionStateMessage,
} from "@reactor-models/happy-oyster-adventure-1-5/core";
import {
  useHappyOysterAdventure15,
  useHappyOysterAdventure15SessionState,
} from "@reactor-models/happy-oyster-adventure-1-5/react";

export type Snapshot = HappyOysterAdventure15SessionStateMessage;

/** One thing to do with the session. The opening image uploads on the way. */
export type WorldPlan =
  | {
      kind: "create";
      title: string;
      image: () => Promise<File>;
      params: Omit<
        HappyOysterAdventure15CreateWorldParams,
        "first_frame_image"
      >;
    }
  | { kind: "attach"; title: string; worldId: string };

interface Session extends ReturnType<typeof useHappyOysterAdventure15> {
  /** The model's snapshot, null until this connection delivers one. */
  snapshot: Snapshot | null;
  /** The world on its way to a first travel, null once it is under way. */
  plan: WorldPlan | null;
  error: string | null;
  travelSeconds: number;
  setTravelSeconds: (seconds: number) => void;
  run: (plan: WorldPlan) => void;
  travel: () => Promise<void>;
  end: () => Promise<void>;
  exit: () => Promise<void>;
}

const Context = createContext<Session | null>(null);

export function useAdventure15Session() {
  const session = useContext(Context);
  if (!session)
    throw new Error("Adventure 1.5 screens require Adventure15Session.");
  return session;
}

export function Adventure15Session({ children }: { children: ReactNode }) {
  const api = useHappyOysterAdventure15();
  const { run: command } = useCommand();
  const { status, sessionId } = api;
  const [stored, setStored] = useState<Snapshot | null>(null);
  const [plan, setPlan] = useState<WorldPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [travelSeconds, setTravelSeconds] = useState(120);
  const [tick, setTick] = useState(0);
  const progress = useRef({ busy: false, connected: false, sent: false });

  const ready = status === "ready";
  const snapshot = ready ? stored : null;
  useHappyOysterAdventure15SessionState(setStored);

  // A snapshot belongs to one connection. Drop it with the connection, and ask
  // for a fresh one, in case the connect-time broadcast came too early to hear.
  const getState = useRef(api.getState);
  getState.current = api.getState;
  useEffect(() => {
    setStored(null);
    if (!ready) return;
    let current = true;
    void getState.current().then((reply) => {
      // A broadcast that arrived meanwhile is newer than this reply.
      if (current && reply) setStored((newer) => newer ?? reply);
    });
    return () => {
      current = false;
    };
  }, [ready, sessionId]);

  const stop = useCallback((reason: string | null) => {
    setPlan(null);
    setError(reason);
  }, []);

  const travel = async () => {
    await command(
      "start_travel",
      () => api.startTravel({ max_seconds: travelSeconds }),
      { expectsReply: false }
    );
  };

  const sendPlan = async (next: WorldPlan) => {
    const outcome =
      next.kind === "attach"
        ? await command(
            "attach_world",
            () => api.attachWorld({ world_id: next.worldId }),
            { expectsReply: false }
          )
        : await (async () => {
            const image = await api.uploadFile(await next.image());
            return command(
              "create_world",
              () =>
                api.createWorld({ ...next.params, first_frame_image: image }),
              { expectsReply: false }
            );
          })();
    if (!outcome.ok) return stop(null);
    // The next step reads the phase, so make sure it is this world's.
    const reply = await api.getState();
    if (reply) setStored(reply);
    progress.current.sent = true;
  };

  useEffect(() => {
    const at = progress.current;
    if (!plan || at.busy) return;
    const step = (work: Promise<void>) => {
      at.busy = true;
      void work
        .catch((cause) =>
          stop(cause instanceof Error ? cause.message : String(cause))
        )
        .finally(() => {
          at.busy = false;
          setTick((value) => value + 1);
        });
    };

    if (status === "disconnected") {
      if (at.connected || at.sent) return stop("The connection was lost.");
      at.connected = true;
      return step(prepareToken().then(() => api.connect(fetchToken)));
    }
    if (!snapshot) return;
    if (!at.sent) return step(sendPlan(plan));
    if (snapshot.phase === "failed") return stop(null);
    if (snapshot.phase === "ready")
      return step(travel().then(() => stop(null)));
    // The generated methods change identity on every render; the steps
    // move on status, phase, and the end of the previous step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, status, snapshot, tick]);

  const session: Session = {
    ...api,
    snapshot,
    plan,
    error,
    travelSeconds,
    setTravelSeconds,
    run: (next) => {
      progress.current = { busy: false, connected: false, sent: false };
      setError(null);
      setPlan(next);
    },
    travel,
    end: async () => {
      const outcome = await command("end_travel", api.endTravel);
      if (outcome.ok && outcome.reply) setStored(outcome.reply);
    },
    exit: async () => {
      stop(null);
      await api.disconnect();
    },
  };
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
