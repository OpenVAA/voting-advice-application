/**
 * Sizing rules for the video box.
 *
 * A video is sized in one of two modes:
 * - `ratio`: the video has a configured aspect ratio, which the box keeps. The video is contained inside the box and letterboxed when its own shape differs.
 * - `fitted`: the video has no configured ratio. The box fills its container at a fixed height and the video covers it, cropped at the configured alignment.
 *
 * Neither mode depends on the video's metadata, so nothing shifts when it loads. The size expressions use `cqw`, which resolves against the nearest ancestor query container and falls back to the small viewport when there is none.
 */

import { VIDEO_ALIGNMENTS } from '@openvaa/app-shared';
import type { VideoAlignment } from '@openvaa/app-shared';

/**
 * The CSS `object-position` for each alignment.
 */
export const OBJECT_POSITION: Readonly<Record<VideoAlignment, string>> = Object.freeze({
  center: 'center',
  top: 'center top',
  bottom: 'center bottom',
  left: 'left center',
  right: 'right center',
  'top-left': 'left top',
  'top-right': 'right top',
  'bottom-left': 'left bottom',
  'bottom-right': 'right bottom'
});

/**
 * The CSS `object-position` for an alignment. Any value that is not one of the known alignments yields `center`, so no raw value ever reaches a style.
 * @param alignment - The configured alignment, possibly missing or invalid.
 * @returns A value from `OBJECT_POSITION`.
 */
export function objectPosition(alignment: unknown): string {
  if (!(VIDEO_ALIGNMENTS as ReadonlyArray<unknown>).includes(alignment)) return OBJECT_POSITION.center;
  return OBJECT_POSITION[alignment as VideoAlignment];
}

/**
 * How the video box is sized: from the configured ratio, or fitted to its container.
 */
export type VideoSizingMode = 'ratio' | 'fitted';

/**
 * The sizing mode for a video.
 * @param aspectRatio - The configured aspect ratio, if any.
 * @returns `ratio` for a positive finite ratio, otherwise `fitted`.
 */
export function sizingMode(aspectRatio: number | undefined): VideoSizingMode {
  return typeof aspectRatio === 'number' && Number.isFinite(aspectRatio) && aspectRatio > 0 ? 'ratio' : 'fitted';
}

/**
 * The height of the box in `fitted` mode: a square on narrow containers, at most 36rem.
 */
export const FITTED_HEIGHT = 'min(36rem, 100cqw)';

/**
 * The maximum height of the box in `ratio` mode: at most 36rem and never taller than the container width allows for the ratio in `--video-aspectRatio`.
 */
export const RATIO_MAX_HEIGHT = 'min(36rem, calc(100cqw / var(--video-aspectRatio)))';

/**
 * The minimum width of the box in `ratio` mode: the width of a 36rem-high box at the ratio in `--video-aspectRatio`, capped at the full width.
 */
export const RATIO_MIN_WIDTH = 'min(100%, calc(36rem * var(--video-aspectRatio)))';

/**
 * A rectangle inside the video box, in percent of the box.
 */
export type PictureRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * Where the picture of a contained, letterboxed video lies inside its box, so an overlay can be placed over the picture rather than the bars.
 * @param boxRatio - The box's width divided by its height.
 * @param mediaRatio - The video's width divided by its height.
 * @returns The centred picture rectangle in percent, or the full box when either ratio is not a positive finite number.
 */
export function pictureRect(boxRatio: number, mediaRatio: number): PictureRect {
  if (!isPositiveFinite(boxRatio) || !isPositiveFinite(mediaRatio)) return { left: 0, top: 0, width: 100, height: 100 };
  if (mediaRatio >= boxRatio) {
    const height = (boxRatio / mediaRatio) * 100;
    return { left: 0, top: (100 - height) / 2, width: 100, height };
  }
  const width = (mediaRatio / boxRatio) * 100;
  return { left: (100 - width) / 2, top: 0, width, height: 100 };
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}
