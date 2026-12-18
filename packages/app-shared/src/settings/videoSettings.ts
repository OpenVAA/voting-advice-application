/**
 * The ways a video without a waiting loop can start: `autoplay` plays it muted as soon as it is shown, `click` shows its poster with a play button until the voter presses it.
 */
export const VIDEO_START_MODES = ['autoplay', 'click'] as const;

/**
 * How a video without a waiting loop starts: muted autoplay or the poster with a play button.
 */
export type VideoStartMode = (typeof VIDEO_START_MODES)[number];

/**
 * The parts of a video that can be kept visible when the video is cropped to fill its box.
 */
export const VIDEO_ALIGNMENTS = [
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right'
] as const;

/**
 * Which part of a video stays visible when the video is cropped to fill its box.
 */
export type VideoAlignment = (typeof VIDEO_ALIGNMENTS)[number];
