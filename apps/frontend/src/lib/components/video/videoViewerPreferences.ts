/**
 * The viewer's video preferences: caption size, colour and background, and playback speed.
 *
 * A stored value is untrusted, so it is read only through `sanitizeVideoViewerPreferences`, which checks every member against its allowlist and falls back to the default member by member.
 */

/**
 * The caption sizes, in percent of the player's font size.
 */
export const CAPTION_SIZES = ['100', '125', '150', '200'] as const;

/**
 * A caption size, in percent of the player's font size.
 */
export type CaptionSize = (typeof CAPTION_SIZES)[number];

/**
 * The caption colour presets, named by their text colour.
 */
export const CAPTION_COLOURS = ['white', 'yellow', 'black'] as const;

/**
 * A caption colour preset.
 */
export type CaptionColour = (typeof CAPTION_COLOURS)[number];

/**
 * The caption backgrounds: opaque, semi-transparent, or none with an outline around the text.
 */
export const CAPTION_BACKGROUNDS = ['solid', 'translucent', 'none'] as const;

/**
 * A caption background.
 */
export type CaptionBackground = (typeof CAPTION_BACKGROUNDS)[number];

/**
 * The playback speeds offered to the viewer.
 */
export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

/**
 * A playback speed.
 */
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

/**
 * The viewer's video preferences, applied to every video on the device.
 */
export type VideoViewerPreferences = {
  captionSize: CaptionSize;
  captionColour: CaptionColour;
  captionBackground: CaptionBackground;
  playbackRate: PlaybackRate;
};

/**
 * The preferences used when none are stored, and the fallback for every invalid member.
 */
export const DEFAULT_VIDEO_VIEWER_PREFERENCES: Readonly<VideoViewerPreferences> = Object.freeze({
  captionSize: '100',
  captionColour: 'white',
  captionBackground: 'translucent',
  playbackRate: 1
});

function pick<TValue>(allowed: ReadonlyArray<TValue>, value: unknown, fallback: TValue): TValue {
  return (allowed as ReadonlyArray<unknown>).includes(value) ? (value as TValue) : fallback;
}

/**
 * Sanitise a possibly tampered or outdated preferences value.
 * @param value - Any value, typically read from storage.
 * @returns A new preferences object holding only allowlisted members; each invalid or missing member is replaced by its default, and unknown keys are dropped.
 */
export function sanitizeVideoViewerPreferences(value: unknown): VideoViewerPreferences {
  const source: Record<string, unknown> =
    value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const defaults = DEFAULT_VIDEO_VIEWER_PREFERENCES;
  return {
    captionSize: pick(CAPTION_SIZES, source.captionSize, defaults.captionSize),
    captionColour: pick(CAPTION_COLOURS, source.captionColour, defaults.captionColour),
    captionBackground: pick(CAPTION_BACKGROUNDS, source.captionBackground, defaults.captionBackground),
    playbackRate: pick(PLAYBACK_RATES, source.playbackRate, defaults.playbackRate)
  };
}
