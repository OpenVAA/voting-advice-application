import { describe, expect, it } from 'vitest';
import { sameIdList, withUnofferedTypes } from './scopeFields';

describe('sameIdList', () => {
  it('treats null and an empty list as the same scope', () => {
    expect(sameIdList(null, [])).toBe(true);
  });

  it('ignores the order of the ids', () => {
    expect(sameIdList(['a', 'b'], ['b', 'a'])).toBe(true);
  });

  it('tells lists of different ids apart', () => {
    expect(sameIdList(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('withUnofferedTypes', () => {
  it('keeps a stored entity type the form does not offer', () => {
    expect(withUnofferedTypes(['candidate'], ['alliance', 'candidate'])).toEqual(['candidate', 'alliance']);
  });

  it('keeps all when nothing is checked', () => {
    expect(withUnofferedTypes(null, ['alliance'])).toBeNull();
  });
});
