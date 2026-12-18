import type { SvelteHTMLElements } from 'svelte/elements';
import type { PlayButtonAction, VideoControl } from './Video.type';

export type VideoControlsProps = SvelteHTMLElements['div'] & {
  /**
   * The playback position in seconds.
   */
  currentTime: number;
  /**
   * The length of the video in seconds. May be `NaN` or `Infinity` before the metadata has loaded or for a stream.
   */
  duration: number;
  /**
   * Whether the video is at the end (with a small margin).
   */
  atEnd: boolean;
  /**
   * Whether the sound is off.
   */
  muted: boolean;
  /**
   * Whether the captions are hidden.
   */
  textTracksHidden: boolean;
  /**
   * The current action of the combined play/pause/replay button.
   */
  playButtonAction: PlayButtonAction;
  /**
   * Whether the player is in fullscreen.
   */
  fullscreen: boolean;
  /**
   * The controls to hide. All are shown if the list is not defined. @default undefined
   */
  hideControls?: Array<VideoControl>;
  /**
   * Whether to highlight the jump back button, while the left tap zone is pressed. @default false
   */
  jumpBackPressed?: boolean;
  /**
   * Whether to highlight the jump forward button, while the right tap zone is pressed. @default false
   */
  jumpForwardPressed?: boolean;
  /**
   * Whether to highlight the play button, while the middle tap zone is pressed. @default false
   */
  togglePlayPressed?: boolean;
  /**
   * Called when the transcript button is pressed.
   */
  onTranscript: () => void;
  /**
   * Called when the caption button is pressed, after `onTryUnmute`.
   */
  onCaptions: () => void;
  /**
   * Called when the settings button is pressed.
   */
  onSettings: () => void;
  /**
   * Called when the fullscreen button is pressed.
   */
  onFullscreen: () => void;
  /**
   * Called with `-1` or `+1` when a jump button is pressed, after `onTryUnmute`.
   */
  onJump: (steps: number) => void;
  /**
   * Called when the play/pause/replay button is pressed, after `onTryUnmute`.
   */
  onTogglePlay: () => void;
  /**
   * Called when the sound button is pressed.
   */
  onSound: () => void;
  /**
   * Called with the time in seconds, within the video, that the seek slider is moved to by a drag, a tap or a key.
   */
  onSeek: (time: number) => void;
  /**
   * Called in the capture phase when a tap zone is pressed: `-1` for the left, `0` for the middle and `1` for the right zone.
   */
  onScreenJump: (steps: -1 | 0 | 1) => void;
  /**
   * Called on any press of a tap zone, and before the caption, jump and play buttons' own handlers.
   */
  onTryUnmute: () => void;
};
