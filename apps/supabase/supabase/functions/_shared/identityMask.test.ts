/**
 * The identifier mask spec read from `IDENTITY_MATCH_MASK`: the default, a valid spec, and every malformed value falling back field by field without throwing.
 */

import { describe, expect, it } from 'vitest';
import { DEFAULT_IDENTITY_MASK, resolveIdentityMask } from './identityMask.ts';

describe('DEFAULT_IDENTITY_MASK', () => {
  it('keeps seven characters before the mask and one after it', () => {
    expect(DEFAULT_IDENTITY_MASK).toEqual({ keepStart: 7, keepEnd: 1, mask: '***' });
  });

  it('is frozen', () => {
    expect(Object.isFrozen(DEFAULT_IDENTITY_MASK)).toBe(true);
  });
});

describe('resolveIdentityMask', () => {
  it.each([[undefined], [''], ['   ']])('reads %j as the default', (value) => {
    expect(resolveIdentityMask(value)).toEqual(DEFAULT_IDENTITY_MASK);
  });

  it('reads a valid spec as given', () => {
    expect(resolveIdentityMask('{"keepStart":4,"keepEnd":2,"mask":"…"}')).toEqual({
      keepStart: 4,
      keepEnd: 2,
      mask: '…'
    });
  });

  it('reads a partial spec over the default', () => {
    expect(resolveIdentityMask('{"keepEnd":0}')).toEqual({ keepStart: 7, keepEnd: 0, mask: '***' });
  });

  it.each([['not json'], ['[]'], ['null'], ['42'], ['"text"'], ['{']])('reads %j as the default', (value) => {
    expect(() => resolveIdentityMask(value)).not.toThrow();
    expect(resolveIdentityMask(value)).toEqual(DEFAULT_IDENTITY_MASK);
  });

  it('falls back field by field when a field has the wrong type', () => {
    expect(resolveIdentityMask('{"keepStart":"x","keepEnd":3,"mask":7}')).toEqual({
      keepStart: 7,
      keepEnd: 3,
      mask: '***'
    });
  });

  it.each([
    ['{"keepStart":-3}', 0],
    ['{"keepStart":1e9}', 64],
    ['{"keepStart":64}', 64],
    ['{"keepStart":65}', 64],
    ['{"keepStart":2.9}', 2]
  ])('clamps %s to keepStart %i', (value, keepStart) => {
    expect(resolveIdentityMask(value).keepStart).toBe(keepStart);
  });

  it('clamps keepEnd the same way', () => {
    expect(resolveIdentityMask('{"keepEnd":-1}').keepEnd).toBe(0);
    expect(resolveIdentityMask('{"keepEnd":1000}').keepEnd).toBe(64);
  });

  it('keeps a mask of sixteen characters and refuses a longer one', () => {
    expect(resolveIdentityMask(JSON.stringify({ mask: 'x'.repeat(16) })).mask).toBe('x'.repeat(16));
    expect(resolveIdentityMask(JSON.stringify({ mask: 'x'.repeat(17) })).mask).toBe('***');
    expect(resolveIdentityMask(JSON.stringify({ mask: 'x'.repeat(100) })).mask).toBe('***');
  });

  it('counts the mask in characters, not code units', () => {
    expect(resolveIdentityMask(JSON.stringify({ mask: '🔒'.repeat(16) })).mask).toBe('🔒'.repeat(16));
  });

  it('returns a new object each time, never the default itself', () => {
    expect(resolveIdentityMask(undefined)).not.toBe(DEFAULT_IDENTITY_MASK);
  });
});
