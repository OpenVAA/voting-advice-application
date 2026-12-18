import { describe, expect, it } from 'vitest';
import { sameIdList, scopeErrorGroup, withUnofferedTypes } from './scopeFields';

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

describe('scopeErrorGroup', () => {
  const one = [{ id: 'e1' }];
  const two = [{ id: 'e1' }, { id: 'e2' }];

  it('is the elections while more than one is shown', () => {
    expect(scopeErrorGroup({ elections: two, constituencies: one })).toBe('elections');
  });

  it('is the constituencies when the elections are hidden', () => {
    expect(scopeErrorGroup({ elections: one, constituencies: one })).toBe('constituencies');
  });

  it('is the entity types when no other group is shown', () => {
    expect(scopeErrorGroup({ elections: one, constituencies: [] })).toBe('entityTypes');
  });
});
