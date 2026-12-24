/**
 * The look shared by the buttons drawn over a video.
 */

/**
 * A dark disc inside a white ring, so a button keeps at least 3:1 against any picture: the ring against dark areas, the disc against light ones.
 */
export const OVERLAY_DISC_CLASS =
  'rounded-full bg-black/60 ring-2 ring-white hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black focus-visible:ring-offset-2 focus-visible:ring-offset-black';

/**
 * The look of an overlay icon button while it is pressed.
 */
export const OVERLAY_PRESS_CLASS = 'active:bg-white active:!text-black';
