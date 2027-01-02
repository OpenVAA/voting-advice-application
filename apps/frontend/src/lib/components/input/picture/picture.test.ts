import { describe, expect, it } from 'vitest';
import { colorOf, hexOf, isUntouched, NO_EDITS, turnCrop, turnLeft, WHOLE_PICTURE } from './picture';
import type { PictureCrop } from './picture';

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function rounded({ x, y, w, h }: PictureCrop): PictureCrop {
  return { x: round(x), y: round(y), w: round(w), h: round(h) };
}

describe('the part kept through a turn', () => {
  it('follows the picture a quarter turn to the left', () => {
    // A part at the top right of the picture is at its top left after the turn.
    expect(rounded(turnCrop({ x: 0.6, y: 0, w: 0.4, h: 0.2 }))).toEqual({ x: 0, y: 0, w: 0.2, h: 0.4 });
  });

  it('is where it was after four turns', () => {
    const crop = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
    expect(rounded([1, 2, 3, 4].reduce(turnCrop, crop))).toEqual(crop);
  });

  it('keeps the whole picture whole', () => {
    expect(rounded(turnCrop(WHOLE_PICTURE))).toEqual(WHOLE_PICTURE);
  });
});

describe('the edits of a picture', () => {
  it('count the turns to the left, and four as none', () => {
    const turned = [1, 2, 3].reduce((edits) => turnLeft(edits), NO_EDITS);
    expect(turned.turns).toBe(3);
    expect(isUntouched(turned)).toBe(false);
    expect(isUntouched(turnLeft(turned))).toBe(true);
  });

  it('are none only without a crop and a removed colour', () => {
    expect(isUntouched(NO_EDITS)).toBe(true);
    expect(isUntouched({ ...NO_EDITS, crop: { x: 0, y: 0, w: 0.5, h: 1 } })).toBe(false);
    expect(isUntouched({ ...NO_EDITS, background: { color: [255, 255, 255], tolerance: 12, enclosed: false } })).toBe(
      false
    );
  });
});

describe('a colour as hex text', () => {
  it('is written with two digits a channel', () => {
    expect(hexOf([255, 0, 10])).toBe('#ff000a');
  });

  it('is read back as the same colour', () => {
    expect(colorOf('#ff000a')).toEqual([255, 0, 10]);
    expect(colorOf(hexOf([12, 34, 56]))).toEqual([12, 34, 56]);
  });
});
