// The parts of the model's `state_update` snapshot this app shows. The model
// sends the snapshot on connect and after every change, so it is the source of
// truth: nothing here is guessed from a click.
export interface XmaxX22UiState {
  /** Whether a run is producing `main_video` frames. */
  generating: boolean;
  /** The active instruction, or null when none is set. "" is a valid prompt. */
  prompt: string | null;
  /** Output size, fixed for the session once the first run starts. */
  width: number | null;
  height: number | null;
}

export const DEFAULT_UI_STATE: XmaxX22UiState = {
  generating: false,
  prompt: null,
  width: null,
  height: null,
};
