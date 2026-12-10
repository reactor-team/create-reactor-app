// Reading a refused command out of the SDK's `error` event.
//
// A refusal reaches the app as a failure with `operation: "sendCommand"`,
// `code` set to the model's code (`NOT_LIVE`), and a message the SDK words
// `command 'switch_reference' failed (NOT_LIVE): …`
// The code is typed and stable, so it decides what the failure is. The
// message is parsed only for the command name and the model's reason, and
// refusal.test.mjs pins that wording, so an SDK that rewords it fails a test
// here instead of changing what every app shows.
//
// This module has no imports, so `node --test` runs its tests without an
// install.

/** `byModel` is false for a failure the SDK raised itself (`INVALID_STATE`,
 *  `ABORTED`, a timeout): the command did not reach the model, so the model
 *  did not refuse it. */
export type Refusal = {
  command: string;
  code: string;
  reason: string;
  byModel: boolean;
};

/** The fields of the SDK's `ReactorError` this module reads. */
export type CommandFailure = {
  code: string;
  message: string;
  operation?: string | undefined;
};

export const GENERIC_REFUSAL = "The model refused this command.";

const COMMAND_FAILURE = /^command '([^']+)' failed \(([^)]*)\): ([\s\S]*)$/;

/** The SDK's own codes are upper case (`INVALID_STATE`); a model's are
 *  usually snake_case. This model's are upper case too (`NOT_LIVE`), so
 *  here a failure whose message does not parse shows the SDK's message. */
const MODEL_CODE = /^[a-z][a-z0-9_]*$/;

/** The refusal `failure` reports for `command`. A model's refusal whose
 *  message does not parse keeps its code and shows the generic reason, never
 *  the SDK's wording. A failure the SDK raised itself (no session yet, say)
 *  shows the SDK's message. */
export function refusalOf(command: string, failure: CommandFailure): Refusal {
  const match = COMMAND_FAILURE.exec(failure.message);
  if (match)
    return {
      command,
      code: failure.code || match[2],
      reason: match[3],
      byModel: true,
    };
  if (MODEL_CODE.test(failure.code)) {
    return {
      command,
      code: failure.code,
      reason: GENERIC_REFUSAL,
      byModel: true,
    };
  }
  return {
    command,
    code: failure.code,
    reason: failure.message,
    byModel: false,
  };
}

/** True for a model's refusal of a command: a `sendCommand` failure in the
 *  SDK's `command '<name>' failed (<code>): <reason>` wording, or one with a
 *  model's snake_case code. False for a failure the SDK raised itself
 *  (`INVALID_STATE`, `ABORTED`, `MESSAGE_TOO_LARGE`, a timeout). */
export function isModelRefusal(failure: CommandFailure): boolean {
  if (failure.operation !== "sendCommand") return false;
  return COMMAND_FAILURE.test(failure.message) || MODEL_CODE.test(failure.code);
}

/** True for a failure that belongs to `command`. A failure whose message
 *  names no command (one that never reached the model, or one the SDK
 *  worded another way) belongs to whichever call is in flight. */
export function belongsTo(command: string, failure: CommandFailure): boolean {
  if (failure.operation !== "sendCommand") return false;
  const match = COMMAND_FAILURE.exec(failure.message);
  return !match || match[1] === command;
}

/** A model message, as the SDK's `message` event delivers it. */
export type ModelMessage = { type: string; data: unknown };

/** The refusal a `command_error` message reports, or null for any other
 *  message. This model refuses a command by sending `command_error` and then
 *  finishing the command, so the call itself succeeds: the message is the
 *  only place the refusal shows. */
export function refusalFromMessage(message: ModelMessage): Refusal | null {
  if (message.type !== "command_error") return null;
  const data = message.data as
    | { command?: unknown; code?: unknown; reason?: unknown }
    | null
    | undefined;
  if (!data || typeof data.command !== "string") return null;
  return {
    command: data.command,
    code: typeof data.code === "string" && data.code ? data.code : "refused",
    reason:
      typeof data.reason === "string" && data.reason
        ? data.reason
        : GENERIC_REFUSAL,
    byModel: true,
  };
}

/** What changes the session error that `useSessionError()` shows. `reset`
 *  is a new `reactor`; `status` is each connection status it moves through. */
export type SessionErrorEvent<F extends CommandFailure> =
  | { kind: "reset" }
  | { kind: "error"; error: F }
  | { kind: "status"; status: string };

/** The session error after one event. A model refusal never replaces it;
 *  the command that was refused shows that. A new connection attempt clears
 *  it, because the same `reactor` survives disconnect() and connect():
 *  otherwise the last connection's failure would still show after a
 *  successful reconnect, and come back as current on the next disconnect. */
export function nextSessionError<F extends CommandFailure>(
  current: F | undefined,
  event: SessionErrorEvent<F>,
): F | undefined {
  switch (event.kind) {
    case "reset":
      return undefined;
    case "error":
      return isModelRefusal(event.error) ? current : event.error;
    case "status":
      return event.status === "connecting" || event.status === "ready"
        ? undefined
        : current;
  }
}
