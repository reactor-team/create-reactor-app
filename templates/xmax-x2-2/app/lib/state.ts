import type { XmaxX22StateUpdateMessage } from "@reactor-models/xmax-x2-2";
import type { XmaxX22UiState } from "./types";

// Projects a `state_update` snapshot into XmaxX22UiState. It returns the
// previous object when nothing changed, so React skips the render: during a
// drag the model sends a snapshot for every pointer window, and only its
// `pointers` field differs.
export function reduce(
  state: XmaxX22UiState,
  { generating, prompt, width, height }: XmaxX22StateUpdateMessage
): XmaxX22UiState {
  const same =
    state.generating === generating &&
    state.prompt === prompt &&
    state.width === width &&
    state.height === height;
  return same ? state : { generating, prompt, width, height };
}
