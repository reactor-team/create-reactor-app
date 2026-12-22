"use client";

// The live controls: held keys, one-shot actions, and instructions.
//
// `setKeys` takes every key held right now, by its browser name, so chords need
// no mapping: W and A together are ["w", "a"]. Each change sends the whole set.
// Everything is released when the window or the page loses focus, and when a
// text field takes it, because the keyup never arrives in those cases, and when
// the travel ends.

import { useCallback, useEffect, useRef, useState } from "react";
import { useCommand } from "@/app/lib/command";
import { Button } from "@/components/ui/button";
import { Key } from "../AdventureControls";
import { SectionLabel } from "../ui";
import { useAdventure15Session } from "./Adventure15Session";
import type {
  HappyOysterAdventure15PerformActionParams,
  HappyOysterAdventure15SetKeysParams,
} from "@reactor-models/happy-oyster-adventure-1-5/core";

type HeldKey = HappyOysterAdventure15SetKeysParams["keys"][number];
type Action = HappyOysterAdventure15PerformActionParams["action"];

const KEYS: Record<HeldKey, string> = {
  w: "W",
  a: "A",
  s: "S",
  d: "D",
  arrowup: "↑",
  arrowleft: "←",
  arrowdown: "↓",
  arrowright: "→",
  " ": "Jump · Space",
  shift: "Sprint · Shift",
  e: "Pick up · E",
};

// `jump`, `sprint` and `pick_up` are left out: they have keys above.
const ACTIONS: Action[] = [
  "attack",
  "wave",
  "clap",
  "thumbs_up",
  "sit_down",
  "stand_up",
  "lights_on",
  "honk",
];

const isKey = (key: string): key is HeldKey => key in KEYS;
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  !!target.closest('input, textarea, [contenteditable="true"]');

export function Controls() {
  return (
    <>
      <HeldKeys />
      <Actions />
      <Instruct />
    </>
  );
}

function HeldKeys() {
  const { setKeys, status } = useAdventure15Session();
  const [held, setHeld] = useState<ReadonlySet<HeldKey>>(new Set());
  const current = useRef(new Set<HeldKey>());
  const api = useRef({ setKeys, status });
  api.current = { setKeys, status };
  // One send at a time, so a quick press and release keep their order.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const sync = useCallback(() => {
    const keys = [...current.current];
    setHeld(new Set(keys));
    queue.current = queue.current
      .then(() => {
        if (api.current.status === "ready")
          return api.current.setKeys({ keys });
      })
      .catch(() => {});
  }, []);
  const press = useCallback(
    (key: HeldKey) => {
      if (current.current.has(key)) return;
      current.current.add(key);
      sync();
    },
    [sync]
  );
  const release = useCallback(
    (key: HeldKey) => {
      if (current.current.delete(key)) sync();
    },
    [sync]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (isTyping(event.target) || !isKey(key)) return;
      event.preventDefault();
      press(key);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (isKey(key)) release(key);
    };
    const releaseAll = () => {
      if (current.current.size === 0) return;
      current.current.clear();
      sync();
    };
    const onFocus = (event: FocusEvent) => {
      if (isTyping(event.target)) releaseAll();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", releaseAll);
    document.addEventListener("focusin", onFocus);
    return () => {
      releaseAll();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", releaseAll);
      document.removeEventListener("focusin", onFocus);
    };
  }, [press, release, sync]);

  const pad = (key: HeldKey, wide?: boolean) => (
    <Key
      label={KEYS[key]}
      active={held.has(key)}
      wide={wide}
      onDown={() => press(key)}
      onUp={() => release(key)}
    />
  );

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <SectionLabel>Your input</SectionLabel>
      <div className="flex items-start justify-center gap-8">
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-3 grid-rows-2 gap-1.5">
            <span />
            {pad("w")}
            <span />
            {pad("a")}
            {pad("s")}
            {pad("d")}
          </div>
          <span className="text-sm text-white/40">Move</span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-3 grid-rows-2 gap-1.5">
            <span />
            {pad("arrowup")}
            <span />
            {pad("arrowleft")}
            {pad("arrowdown")}
            {pad("arrowright")}
          </div>
          <span className="text-sm text-white/40">Look</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {pad(" ", true)}
        {pad("shift", true)}
        {pad("e", true)}
      </div>
    </div>
  );
}

function Actions() {
  const { performAction } = useAdventure15Session();
  const { run } = useCommand();
  const [firing, setFiring] = useState<Action | null>(null);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <SectionLabel>Actions</SectionLabel>
      <div className="flex flex-wrap gap-1.5">
        {ACTIONS.map((action) => (
          <button
            key={action}
            disabled={!!firing}
            onClick={() => {
              setFiring(action);
              void run("perform_action", () => performAction({ action }), {
                expectsReply: false,
              }).finally(() => setFiring(null));
            }}
            className="rounded-full border border-white/15 px-3.5 py-1.5 font-mono text-xs text-white/70 transition hover:border-white/30 hover:text-white/90 disabled:opacity-40"
          >
            {action.replaceAll("_", " ")}
          </button>
        ))}
      </div>
      <p className="text-[11px] leading-relaxed text-white/30">
        Lights on and honk work when the character is in a vehicle.
      </p>
    </div>
  );
}

function Instruct() {
  const { instruct, snapshot } = useAdventure15Session();
  const { run } = useCommand();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    const outcome = await run(
      "instruct",
      () => instruct({ text: text.trim() }),
      { expectsReply: false }
    );
    // A refused instruction stays in the box, to edit and send again.
    if (outcome.ok) setText("");
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <SectionLabel>Change the scene</SectionLabel>
      <div className="flex gap-1.5">
        <input
          aria-label="Instruction"
          value={text}
          maxLength={2000}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void send();
          }}
          placeholder="Night falls…"
          className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/30 px-3 py-2 font-mono text-sm text-white/85 outline-none transition placeholder:text-white/25 focus:border-white/30 focus:ring-2 focus:ring-primary/20"
        />
        <Button disabled={busy || !text.trim()} onClick={() => void send()}>
          Send
        </Button>
      </div>
      {snapshot && snapshot.instructions.length > 0 && (
        <ol className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1">
          {snapshot.instructions.map((item, index) => (
            <li
              key={index}
              className="flex items-baseline justify-between gap-3 rounded-md border border-white/[0.06] bg-black/20 px-3 py-1.5"
            >
              <span className="min-w-0 break-words text-sm text-white/75">
                {item.text}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-white/35">
                {item.status}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
