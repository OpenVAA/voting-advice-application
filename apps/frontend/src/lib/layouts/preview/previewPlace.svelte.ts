/** The side of the page the Preview button rests at. */
export type PreviewSide = 'start' | 'end';

/** Where the Preview button rests: a side, and a share of the height below the top bar, from 0 at the top to 1 at the bottom. Kept for the visit. */
export const previewPlace = $state<{ side: PreviewSide; height: number }>({ side: 'end', height: 0.7 });

/**
 * A share of the height, kept between 0 and 1.
 * @param share - The share.
 * @returns The share, clamped.
 */
export function clampShare(share: number): number {
  return Math.min(Math.max(share, 0), 1);
}

/**
 * Where a key moves the button: the arrow keys along the page's sides and up and down by a tenth of the height.
 * @param key - The key pressed.
 * @param place - Where the button rests.
 * @param rtl - Whether the page is read from right to left, where the left side is its end.
 * @returns The new place, or `undefined` for any other key.
 */
export function placeAfterKey(
  key: string,
  place: { side: PreviewSide; height: number },
  rtl = false
): { side: PreviewSide; height: number } | undefined {
  switch (key) {
    case 'ArrowLeft':
      return { ...place, side: rtl ? 'end' : 'start' };
    case 'ArrowRight':
      return { ...place, side: rtl ? 'start' : 'end' };
    case 'ArrowUp':
      return { ...place, height: clampShare(place.height - 0.1) };
    case 'ArrowDown':
      return { ...place, height: clampShare(place.height + 0.1) };
    default:
      return undefined;
  }
}
