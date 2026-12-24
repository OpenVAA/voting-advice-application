import { describe, expect, it } from 'vitest';
import { rovingIndex } from './rovingIndex';

function key(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, ...init });
}

describe('rovingIndex', () => {
  it('moves forward and back with the orientation arrows, wrapping at either end', () => {
    expect(rovingIndex(key('ArrowRight'), 0, 3, 'horizontal')).toBe(1);
    expect(rovingIndex(key('ArrowRight'), 2, 3, 'horizontal')).toBe(0);
    expect(rovingIndex(key('ArrowLeft'), 0, 3, 'horizontal')).toBe(2);
    expect(rovingIndex(key('ArrowDown'), 2, 3, 'vertical')).toBe(0);
    expect(rovingIndex(key('ArrowUp'), 1, 3, 'vertical')).toBe(0);
  });

  it('answers all four arrows in both orientations', () => {
    expect(rovingIndex(key('ArrowDown'), 0, 3, 'both')).toBe(1);
    expect(rovingIndex(key('ArrowRight'), 0, 3, 'both')).toBe(1);
    expect(rovingIndex(key('ArrowUp'), 0, 3, 'both')).toBe(2);
    expect(rovingIndex(key('ArrowLeft'), 0, 3, 'both')).toBe(2);
  });

  it('ignores the arrows of the other orientation', () => {
    expect(rovingIndex(key('ArrowDown'), 0, 3, 'horizontal')).toBeUndefined();
    expect(rovingIndex(key('ArrowRight'), 0, 3, 'vertical')).toBeUndefined();
  });

  it('jumps to the first and last item with Home and End', () => {
    expect(rovingIndex(key('Home'), 2, 3, 'vertical')).toBe(0);
    expect(rovingIndex(key('End'), 0, 3, 'horizontal')).toBe(2);
  });

  it('starts at the first or last item when no item has focus', () => {
    expect(rovingIndex(key('ArrowDown'), -1, 3, 'vertical')).toBe(0);
    expect(rovingIndex(key('ArrowUp'), -1, 3, 'vertical')).toBe(2);
  });

  it('answers nothing with a modifier held, without items or for other keys', () => {
    expect(rovingIndex(key('ArrowRight', { altKey: true }), 0, 3, 'horizontal')).toBeUndefined();
    expect(rovingIndex(key('Home', { ctrlKey: true }), 2, 3, 'horizontal')).toBeUndefined();
    expect(rovingIndex(key('End', { metaKey: true }), 0, 3, 'horizontal')).toBeUndefined();
    expect(rovingIndex(key('ArrowDown'), -1, 0, 'vertical')).toBeUndefined();
    expect(rovingIndex(key('Enter'), 0, 3, 'both')).toBeUndefined();
    expect(rovingIndex(key('a'), 0, 3, 'both')).toBeUndefined();
  });
});
