import { describe, expect, it } from 'vitest';
import { closestExternalId } from './closestExternalId';

describe('closestExternalId', () => {
  it('suggests the id one edit away', () => {
    expect(closestExternalId('econmy', ['economy', 'health'])).toBe('economy');
  });

  it('ignores letter case', () => {
    expect(closestExternalId('Economy', ['economy'])).toBe('economy');
  });

  it('suggests nothing beyond the threshold', () => {
    expect(closestExternalId('xyz', ['economy'])).toBeUndefined();
  });

  it('counts an adjacent transposition as one edit', () => {
    expect(closestExternalId('ecnoomy', ['economy'])).toBe('economy');
    expect(closestExternalId('ab', ['ba'])).toBe('ba');
  });

  it('allows a quarter of a long id, and at least two edits', () => {
    expect(closestExternalId('category-environment', ['kategory-envirnment'])).toBe('kategory-envirnment');
    expect(closestExternalId('abcdefgh', ['abcdxyzh'])).toBeUndefined();
    expect(closestExternalId('abc', ['axy'])).toBe('axy');
  });

  it('resolves a tie to the first id in the given order', () => {
    expect(closestExternalId('cat', ['bat', 'hat'])).toBe('bat');
    expect(closestExternalId('cat', ['hat', 'bat'])).toBe('hat');
  });

  it('never suggests an exact match for itself', () => {
    expect(closestExternalId('economy', ['economy'])).toBeUndefined();
    expect(closestExternalId('economy', ['economy', 'econony'])).toBe('econony');
  });

  it('suggests nothing from an empty list', () => {
    expect(closestExternalId('economy', [])).toBeUndefined();
  });
});
