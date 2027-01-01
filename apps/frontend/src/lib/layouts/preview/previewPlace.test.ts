import { describe, expect, it } from 'vitest';
import { clampShare, placeAfterKey } from './previewPlace.svelte';

const PLACE = { side: 'end', height: 0.5 } as const;

describe('placeAfterKey', () => {
  it('moves the button to the side an arrow points at', () => {
    expect(placeAfterKey('ArrowLeft', PLACE)).toEqual({ side: 'start', height: 0.5 });
    expect(placeAfterKey('ArrowRight', { ...PLACE, side: 'start' })).toEqual({ side: 'end', height: 0.5 });
  });

  it('reads the sides the other way on a page read from right to left', () => {
    expect(placeAfterKey('ArrowLeft', { ...PLACE, side: 'start' }, true)?.side).toBe('end');
    expect(placeAfterKey('ArrowRight', PLACE, true)?.side).toBe('start');
  });

  it('moves the button up and down by a tenth, never past an edge', () => {
    expect(placeAfterKey('ArrowUp', PLACE)?.height).toBeCloseTo(0.4);
    expect(placeAfterKey('ArrowDown', PLACE)?.height).toBeCloseTo(0.6);
    expect(placeAfterKey('ArrowUp', { ...PLACE, height: 0.05 })?.height).toBe(0);
    expect(placeAfterKey('ArrowDown', { ...PLACE, height: 0.95 })?.height).toBe(1);
  });

  it('answers nothing for any other key', () => {
    expect(placeAfterKey('Enter', PLACE)).toBeUndefined();
  });
});

describe('clampShare', () => {
  it('keeps a share between 0 and 1', () => {
    expect([clampShare(-1), clampShare(0.3), clampShare(2)]).toEqual([0, 0.3, 1]);
  });
});
