/**
 * The voter's choices in the video player: `videoPreferences`, held in memory for the page session, and `loopPausedPreference`, kept in `sessionStorage` for the tab's session.
 */

import { sessionStorageState } from '#lib/contexts/utils/persistedState.svelte.ts';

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

/**
 * Whether the voter paused the waiting loop. The choice lasts for the tab's session, in `sessionStorage`, so a paused loop stays paused on every later video and after a reload, until the tab is closed.
 */
export const loopPausedPreference = sessionStorageState('video-loopPaused', false);
