"use client";

import {
  useSanaStreaming,
  useSanaStreamingCommandError,
} from "@reactor-models/sana-streaming";
import { useCallback, useRef, useState } from "react";
import { useCommand } from "../lib/command";
import { Button, Panel, cn, EYEBROW, FOCUS_RING } from "./ui";
import { PROMPT_EXAMPLES } from "../lib/examples";

// Prompt draft + preset chips + the active-prompt readout. Prompts can be
// changed mid-stream at any time; the model applies them at the next chunk
// boundary (about one chunk later). The parent keys this component on the
// reset nonce, so a model generation_reset remounts it and clears the draft.
//
// `set_prompt` goes through `run()`: a refused call comes back with the
// model's reason, which <CommandError /> shows.
export function Prompt({ currentPrompt }: { currentPrompt: string | null }) {
  // docs:start apply-prompt
  const { setPrompt, status } = useSanaStreaming();
  const { run } = useCommand();
  const late = useLatePromptFailure();
  const [text, setText] = useState("");

  const ready = status === "ready";
  const apply = async (prompt: string) => {
    if (!ready) return;
    late.reset();
    const outcome = await run("set_prompt", () => setPrompt({ prompt }));
    if (outcome.ok) late.watch();
  };
  // docs:end apply-prompt
  const applyPreset = (prompt: string) => {
    setText(prompt);
    void apply(prompt);
  };

  return (
    <Panel label="Prompt">
      <div className="mb-2 flex flex-wrap gap-1.5">
        {PROMPT_EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            disabled={!ready}
            onClick={() => applyPreset(ex.prompt)}
            className={cn(
              "rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-40 disabled:pointer-events-none",
              FOCUS_RING,
            )}
          >
            {ex.label}
          </button>
        ))}
      </div>
      <textarea
        aria-label="Prompt"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Describe the edit. Changes apply live, about one chunk later."
        rows={3}
        className="w-full resize-none rounded-md border border-zinc-700 bg-zinc-900/40 px-3 py-2 font-mono text-sm leading-relaxed text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-brand/60"
      />
      <Button
        variant="primary"
        size="md"
        onClick={() => void apply(text)}
        disabled={!text.trim() || !ready}
        className="mt-2 w-full"
      >
        Apply prompt
      </Button>
      {late.reason && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          Prompt not applied, the previous one stays active: {late.reason}
        </p>
      )}
      {currentPrompt && (
        <p
          title={currentPrompt}
          className={cn(
            EYEBROW,
            "mt-2 line-clamp-2 break-words normal-case tracking-normal text-zinc-500",
          )}
        >
          active: “{currentPrompt}”
        </p>
      )}
    </Panel>
  );
}

// A prompt the model accepted can still fail later. The model processes a
// prompt when it edits the next chunk, so a prompt it cannot process is
// reported about one chunk after `prompt_accepted`, as a `command_error` for
// `set_prompt`, and the model keeps the prompt it accepted before. The call
// resolved long before that, so this one failure cannot come off the call.
// It is not a refusal: refusals come from `run()`. This hook reads the
// broadcast only between an accepted `set_prompt` from this client and that
// failure, and only for `set_prompt`.
function useLatePromptFailure() {
  const watching = useRef(false);
  const [reason, setReason] = useState<string | null>(null);

  useSanaStreamingCommandError((msg) => {
    if (msg.command !== "set_prompt" || !watching.current) return;
    watching.current = false;
    setReason(msg.reason);
  });

  const watch = useCallback(() => {
    watching.current = true;
  }, []);
  const reset = useCallback(() => {
    watching.current = false;
    setReason(null);
  }, []);
  return { reason, watch, reset };
}
