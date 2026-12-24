/**
 * The viewer's choices in the video player: `videoSessionChoices`, held in memory for the page session, `loopPausedPreference`, kept in `sessionStorage` for the tab's session, and `videoViewerPreferences`, the caption style and playback speed kept in `localStorage` on the device.
 */

import { localStorageState, sessionStorageState } from '#lib/contexts/utils/persistedState.svelte.ts';
import { DEFAULT_VIDEO_VIEWER_PREFERENCES, sanitizeVideoViewerPreferences } from './videoViewerPreferences';
import type { VideoViewerPreferences } from './videoViewerPreferences';

/**
 * The viewer's choices in the video player, held in memory for the page session.
 *
 * `muted` is whether the viewer turned the sound off. `captionsHidden` and `transcriptVisible` are `undefined` until the viewer makes a choice, so a player falls back to its own `showCaptions` and `showTranscript` until then. The choices are kept in module state only: a page reload starts from these defaults.
 *
 * Exposes a `{ current, set, update }` rune handle.
 */
export type VideoSessionChoices = {
  muted: boolean;
  captionsHidden: boolean | undefined;
  transcriptVisible: boolean | undefined;
};

let prefs = $state<VideoSessionChoices>({
  muted: false,
  captionsHidden: undefined,
  transcriptVisible: undefined
});

export const videoSessionChoices = {
  get current(): VideoSessionChoices {
    return prefs;
  },
  set(v: VideoSessionChoices): void {
    prefs = v;
  },
  update(fn: (p: VideoSessionChoices) => VideoSessionChoices): void {
    prefs = fn(prefs);
  }
};

/**
 * Whether the viewer paused the waiting loop. The choice lasts for the tab's session, in `sessionStorage`, so a paused loop stays paused on every later video and after a reload, until the tab is closed.
 */
export const loopPausedPreference = sessionStorageState('video-loopPaused', false);

/**
 * The viewer's caption style and playback speed, kept in `localStorage` and applied to every video on the device.
 *
 * Nothing is stored until the viewer changes a preference, so a device without a choice follows the current defaults.
 *
 * The preferences stay on the device: they are never sent to the backend or to analytics, because a caption style or a slower speed may reveal a disability. The stored value is untrusted, so read it through {@link readVideoViewerPreferences} and write it through {@link writeVideoViewerPreferences}, which both sanitise it.
 */
export const videoViewerPreferences = localStorageState<VideoViewerPreferences>(
  'video-viewerPreferences',
  DEFAULT_VIDEO_VIEWER_PREFERENCES,
  { persistDefault: false }
);

/**
 * Read the viewer's preferences. A reactive read: it tracks the stored value.
 * @returns The stored preferences, sanitised member by member.
 */
export function readVideoViewerPreferences(): VideoViewerPreferences {
  return sanitizeVideoViewerPreferences(videoViewerPreferences.current);
}

/**
 * Change some of the viewer's preferences and store them on the device.
 * @param patch - The members to change; an invalid member is replaced by its default.
 */
export function writeVideoViewerPreferences(patch: Partial<VideoViewerPreferences>): void {
  videoViewerPreferences.set(sanitizeVideoViewerPreferences({ ...readVideoViewerPreferences(), ...patch }));
}
