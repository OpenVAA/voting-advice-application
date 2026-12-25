import { describe, expect, it } from 'vitest';
import { toSearchKey } from './toSearchKey';

describe('toSearchKey', () => {
  it.each([
    ['Åland', 'aland'],
    ['  ÉLECTION Õ ', 'election o'],
    ['A\u030Aland', 'aland'],
    ['', '']
  ])('makes %j into %j', (text, key) => {
    expect(toSearchKey(text)).toBe(key);
  });
});
