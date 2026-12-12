/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { mayResolveAny, mayResolveRow, NO_RESOLVE_RIGHTS, resolveRightsOf } from './resolveRights';
import { groupRow, nameChangeRow, provisionalRow, unconfirmedRow } from './testRows.testUtils';

describe('resolveRightsOf', () => {
  it('reads both flags of the page', () => {
    expect(resolveRightsOf({ may_resolve_nominations: false, may_resolve_names: true })).toEqual({
      nominations: false,
      names: true
    });
  });
});

describe('mayResolveRow', () => {
  const nominationRows = [groupRow('g1'), provisionalRow('p1'), unconfirmedRow('u1')];

  it('gives the nomination rows to the right to resolve nominations alone', () => {
    for (const row of nominationRows) {
      expect(mayResolveRow(row, { nominations: true, names: false })).toBe(true);
      expect(mayResolveRow(row, { nominations: false, names: true })).toBe(false);
    }
  });

  it('gives a name change to the right to decide names alone', () => {
    expect(mayResolveRow(nameChangeRow('r1'), { nominations: false, names: true })).toBe(true);
    expect(mayResolveRow(nameChangeRow('r1'), { nominations: true, names: false })).toBe(false);
  });
});

describe('mayResolveAny', () => {
  it('holds with either right and not with neither', () => {
    expect(mayResolveAny({ nominations: true, names: false })).toBe(true);
    expect(mayResolveAny({ nominations: false, names: true })).toBe(true);
    expect(mayResolveAny(NO_RESOLVE_RIGHTS)).toBe(false);
  });

  it('holds in a view narrowed to a kind only with the right to resolve that kind', () => {
    const nameDecider = { nominations: false, names: true };
    for (const kind of ['requested-party', 'requested-alliance', 'provisional', 'unconfirmed'] as const) {
      expect(mayResolveAny(nameDecider, kind), kind).toBe(false);
      expect(mayResolveAny({ nominations: true, names: false }, kind), kind).toBe(true);
    }
    expect(mayResolveAny(nameDecider, 'name-change')).toBe(true);
    expect(mayResolveAny({ nominations: true, names: false }, 'name-change')).toBe(false);
  });
});
