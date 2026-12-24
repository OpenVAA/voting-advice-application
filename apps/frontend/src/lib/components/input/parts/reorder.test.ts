import { describe, expect, it, vi } from 'vitest';
import { focusMoveButton, itemPosition, swapAdjacent } from './reorder';
import type { MoveDirection } from './reorder';

describe('swapAdjacent', () => {
  it('swaps an item with the one above it', () => {
    expect(swapAdjacent(['a', 'b', 'c'], 2, 'up')).toEqual(['a', 'c', 'b']);
  });

  it('swaps an item with the one below it', () => {
    expect(swapAdjacent(['a', 'b', 'c'], 0, 'down')).toEqual(['b', 'a', 'c']);
  });

  it('leaves the given list unchanged', () => {
    const items = ['a', 'b'];
    swapAdjacent(items, 0, 'down');
    expect(items).toEqual(['a', 'b']);
  });

  it.each<[number, MoveDirection]>([
    [0, 'up'],
    [2, 'down'],
    [-1, 'down'],
    [3, 'up']
  ])('returns undefined for index %i moved %s', (index, direction) => {
    expect(swapAdjacent(['a', 'b', 'c'], index, direction)).toBeUndefined();
  });
});

describe('focusMoveButton', () => {
  function button(disabled = false): HTMLButtonElement {
    const element = document.createElement('button');
    element.disabled = disabled;
    document.body.appendChild(element);
    return element;
  }

  it('focuses the button of the pressed direction while it is enabled', () => {
    const up = button();
    const down = button();
    focusMoveButton((d) => (d === 'up' ? up : down), 'up');
    expect(document.activeElement).toBe(up);
  });

  it('focuses the other button when the pressed one is disabled', () => {
    const up = button(true);
    const down = button();
    focusMoveButton((d) => (d === 'up' ? up : down), 'up');
    expect(document.activeElement).toBe(down);
  });

  it('focuses the other button when the pressed one is missing', () => {
    const up = button();
    focusMoveButton((d) => (d === 'up' ? up : null), 'down');
    expect(document.activeElement).toBe(up);
  });
});

describe('itemPosition', () => {
  it('names the one-based position of the count', () => {
    const t = vi.fn((key: string, params?: Record<string, unknown>) => `${key}:${JSON.stringify(params)}`);
    expect(itemPosition(t, 1, 3)).toBe(
      `components.input.itemPosition:${JSON.stringify({ position: '2', count: '3' })}`
    );
  });
});
