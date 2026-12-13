/**
 * The voter's choices in the video player, held in memory for the page session.
 *
 * `muted` is whether the voter turned the sound off. `textTracksHidden` and `transcriptVisible` are `undefined` until the voter makes a choice, so a player falls back to its own `showCaptions` and `showTranscript` until then. The choices are kept in module state only: a page reload starts from these defaults.
 *
 * Exposes a `{ current, set, update }` rune handle.
 */
export type VideoPreferences = {
  muted: boolean;
  textTracksHidden: boolean | undefined;
  transcriptVisible: boolean | undefined;
};

let prefs = $state<VideoPreferences>({
  muted: false,
  textTracksHidden: undefined,
  transcriptVisible: undefined
});

export const videoPreferences = {
  get current(): VideoPreferences {
    return prefs;
  },
  set(v: VideoPreferences): void {
    prefs = v;
  },
  update(fn: (p: VideoPreferences) => VideoPreferences): void {
    prefs = fn(prefs);
  }
};
