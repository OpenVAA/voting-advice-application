import { describe, expect, it, vi } from 'vitest';
import { itemPosition } from './reorder';

describe('itemPosition', () => {
  it('names the one-based position of the count', () => {
    const t = vi.fn((key: string, params?: Record<string, unknown>) => `${key}:${JSON.stringify(params)}`);
    expect(itemPosition(t, 1, 3)).toBe(
      `components.input.itemPosition:${JSON.stringify({ position: '2', count: '3' })}`
    );
  });
});
