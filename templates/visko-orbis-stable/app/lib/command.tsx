"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useReactor, type ReactorError } from "@reactor-team/js-sdk";
import {
  belongsTo,
  GENERIC_REFUSAL,
  isModelRefusal,
  refusalFromMessage,
  refusalOf,
  type ModelMessage,
  type Refusal,
} from "./refusal";

// How this app learns that the model refused a command.
//
// The model refuses a command by failing that command's own request. The
// failure carries a stable `code` to branch on (see the model's schema page)
// and a reason written for the person using the app. Only the client that
// sent the command is told, and it is told on its own call.
//
// The SDK never rejects a command call. A refused call resolves `undefined`,
// and the failure arrives on the `error` event with
// `operation: "sendCommand"` and a message of the form
// `command 'set_prompt' failed (<code>): <the model's reason>`
// `run()` below collects that event for the span of one call and hands back
// either the reply or the refusal; refusal.ts reads the failure.
//
// A command that declares a reply (`set_prompt` → `prompt_accepted`)
// resolving `undefined` with no failure attached is still a refusal: a model
// release that reports refusals another way resolves like that. `run()`
// reports it with a generic reason. A command with no reply (`start`,
// `set_seed`) resolves `undefined` on success too, so for it only the failure
// tells.
//
// This model's current release does not refuse that way yet: it sends a
// `command_error` message and finishes the command, so the call resolves as if
// it succeeded and no failure arrives. `run()` therefore also watches for a
// `command_error` naming its command while the call is in flight, and the
// provider shows any `command_error`, including one for a command that fails
// after its call returned.
//
// A refusal is not a connection problem. The SDK's `lastError` mirrors every
// `error` event, refusals included, so the connection status reads
// `useSessionError()` instead. It skips the model's refusals but keeps a send
// the SDK itself failed (`INVALID_STATE`, a timeout). `run()` reports that one
// too, with `byModel: false`, so the app labels it a failure, not a refusal.

export type { Refusal } from "./refusal";

export type Outcome<T> =
  | { ok: true; reply: T | undefined }
  | { ok: false; refusal: Refusal };

type RunOptions = {
  /** False for a command whose schema declares no reply (`start`,
   *  `set_seed`). */
  expectsReply?: boolean;
};

type CommandValue = {
  refusal: Refusal | null;
  dismiss: () => void;
  run: <T>(
    command: string,
    call: () => Promise<T | undefined>,
    options?: RunOptions,
  ) => Promise<Outcome<T>>;
};

const CommandContext = createContext<CommandValue | null>(null);

/** Holds the latest refusal for `<CommandError />`. Mount it inside the
 *  model's provider. */
export function CommandProvider({ children }: { children: ReactNode }) {
  const reactor = useReactor((s) => s.internal.reactor);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const run = useCallback(
    async <T,>(
      command: string,
      call: () => Promise<T | undefined>,
      { expectsReply = true }: RunOptions = {},
    ): Promise<Outcome<T>> => {
      // Two concurrent calls of the same command can swap reasons, because
      // the `error` event is not tied to a call. This assumes a caller does
      // not send a command again while its earlier call is in flight; one
      // that sends often (a pointer window every frame) skips a send while
      // one is pending.
      let failure: ReactorError | undefined;
      let message: Refusal | undefined;
      const onError = (error: ReactorError) => {
        if (belongsTo(command, error)) failure = error;
      };
      const onMessage = (next: ModelMessage) => {
        const refused = refusalFromMessage(next);
        if (refused?.command === command) message = refused;
      };
      reactor.on("error", onError);
      reactor.on("message", onMessage);
      let reply: T | undefined;
      try {
        reply = await call();
      } finally {
        reactor.off("error", onError);
        reactor.off("message", onMessage);
      }

      if (failure || message || (expectsReply && reply === undefined)) {
        const refused = failure
          ? refusalOf(command, failure)
          : (message ?? {
              command,
              code: "refused",
              reason: GENERIC_REFUSAL,
              byModel: true,
            });
        setRefusal(refused);
        return { ok: false, refusal: refused };
      }
      setRefusal(null);
      return { ok: true, reply };
    },
    [reactor],
  );

  // A `command_error` the model sends outside any `run()` call: a command
  // that fails after its call returned, or one another part of the app sent.
  useEffect(() => {
    const onMessage = (next: ModelMessage) => {
      const refused = refusalFromMessage(next);
      if (refused) setRefusal(refused);
    };
    reactor.on("message", onMessage);
    return () => reactor.off("message", onMessage);
  }, [reactor]);

  const dismiss = useCallback(() => setRefusal(null), []);
  const value = useMemo(
    () => ({ refusal, dismiss, run }),
    [refusal, dismiss, run],
  );
  return (
    <CommandContext.Provider value={value}>{children}</CommandContext.Provider>
  );
}

/** `run(command, call)`: send one command and read its refusal off the call.
 *  Also the latest refusal, for display. */
export function useCommand(): CommandValue {
  const value = useContext(CommandContext);
  if (!value) throw new Error("useCommand used outside CommandProvider");
  return value;
}

/** The latest failure that is not the model's refusal of a command: the
 *  token, the connection, the transport, or a send the SDK itself failed
 *  (`INVALID_STATE`, `ABORTED`, `MESSAGE_TOO_LARGE`, a timeout). */
export function useSessionError(): ReactorError | undefined {
  const reactor = useReactor((s) => s.internal.reactor);
  const status = useReactor((s) => s.status);
  const [error, setError] = useState<ReactorError | undefined>(undefined);
  useEffect(() => {
    setError(undefined);
    const onError = (next: ReactorError) => {
      if (!isModelRefusal(next)) setError(next);
    };
    reactor.on("error", onError);
    return () => reactor.off("error", onError);
  }, [reactor]);
  // The same `reactor` survives disconnect() and connect(), so a new attempt
  // clears the last connection's failure. Otherwise it would still show after
  // a successful reconnect, and come back as current on the next disconnect.
  useEffect(() => {
    if (status === "connecting" || status === "ready") setError(undefined);
  }, [status]);
  return error;
}
