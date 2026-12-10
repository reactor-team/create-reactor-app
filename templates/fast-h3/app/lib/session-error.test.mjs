import assert from "node:assert/strict";
import test from "node:test";
import { nextSessionError } from "./refusal.ts";

// useSessionError() keeps its state with nextSessionError: each `error`
// event and each connection status the store moves through is one event.
function play(events, start = undefined) {
  return events.reduce(nextSessionError, start);
}
const error = (e) => ({ kind: "error", error: e });
const status = (s) => ({ kind: "status", status: s });

const capacity = {
  code: "CONNECTION_FAILED",
  message: "429: no available capacity",
};
const refused = {
  code: "queue_full",
  message: "command 'enqueue' failed (queue_full): The queue is full.",
  operation: "sendCommand",
};
const sendFailed = {
  code: "INVALID_STATE",
  message: "not connected",
  operation: "sendCommand",
};

test("a connection failure shows while disconnected", () => {
  assert.equal(play([status("connecting"), error(capacity), status("disconnected")]), capacity);
});

test("a reconnect clears the last failure, and a later disconnect does not bring it back", () => {
  assert.equal(
    play([
      error(capacity),
      status("disconnected"),
      status("connecting"),
      status("ready"),
      status("disconnected"),
    ]),
    undefined,
  );
});

test("a new attempt clears the failure as soon as it starts connecting", () => {
  assert.equal(play([error(capacity), status("connecting")]), undefined);
});

test("a failure of the new connection replaces the cleared one", () => {
  const next = { code: "CONNECTION_FAILED", message: "token expired" };
  assert.equal(
    play([error(capacity), status("connecting"), error(next), status("disconnected")]),
    next,
  );
});

test("a model refusal never becomes the session error", () => {
  assert.equal(play([status("ready"), error(refused)]), undefined);
  assert.equal(play([error(capacity), error(refused)]), capacity);
});

test("a send the SDK itself failed is a session error", () => {
  assert.equal(play([status("ready"), error(sendFailed)]), sendFailed);
});

test("a new reactor starts with no error", () => {
  assert.equal(play([error(capacity), { kind: "reset" }]), undefined);
});
