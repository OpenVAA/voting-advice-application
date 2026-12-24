import type { SvelteHTMLElements } from 'svelte/elements';
import type { Cue } from './captions/cue.type';
import type { PictureRect } from './videoSizing';
import type { VideoViewerPreferences } from './videoViewerPreferences';

/**
 * The attributes of the overlay's root `<div>` and the overlay's own properties.
 */
export type VideoCaptionsProps = SvelteHTMLElements['div'] & {
  /**
   * The parsed cues, sorted by start.
   */
  cues: ReadonlyArray<Cue>;
  /**
   * The media's current time in seconds.
   */
  currentTime: number;
  /**
   * The language of the caption file.
   */
  lang: string;
  /**
   * The viewer's caption preferences.
   */
  preferences: VideoViewerPreferences;
  /**
   * Whether the user agent reports `prefers-contrast: more`, which makes the background solid.
   * @default false
   */
  prefersMoreContrast?: boolean;
  /**
   * The picture rectangle inside the video box, in percent of the box.
   * @default { left: 0, top: 0, width: 100, height: 100 }
   */
  rect?: PictureRect;
  /**
   * Whether the controls show, in which case the bottom cues are lifted above them.
   * @default false
   */
  liftForControls?: boolean;
};
