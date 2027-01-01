import { describe, expect, it, vi } from 'vitest';
import { computeFiltered, countActiveFilters, listStatus } from './helpers';
import type { AppContext } from '#lib/contexts/app/index.ts';

/**
 * The pure helpers of `helpers.ts`, without the components that use them; its only import is a type.
 *
 * - `computeFiltered` applies the filter group first and the search filter to the group's result, each once per call, returns a fresh array without mutating its input, and passes the list through unchanged for whichever of the two is `undefined`.
 * - `countActiveFilters` returns the number of filters whose `active` flag is set, and 0 when no group is supplied.
 * - `listStatus` returns the message for the number of entities left, and none when nothing is left out.
 *
 * The version counter that makes the component's `$derived.by` re-run is covered by `filterContext.svelte.test.ts`.
 */

class FakeFilter {
  name: string;
  active = false;
  constructor(name = 'f') {
    this.name = name;
  }
  apply<TVal>(targets: Array<TVal>): Array<TVal> {
    return this.active ? [] : [...targets];
  }
  setActive(v: boolean) {
    this.active = v;
  }
}

class FakeGroup {
  filters: Array<FakeFilter>;
  applySpy = vi.fn();
  constructor(filters: Array<FakeFilter>) {
    this.filters = filters;
  }
  get active() {
    return this.filters.some((f) => f.active);
  }
  apply<TVal>(targets: Array<TVal>): Array<TVal> {
    this.applySpy(targets);
    return this.active ? [] : [...targets];
  }
}

class FakeSearchFilter {
  applySpy = vi.fn();
  rule = '';
  apply<TVal>(targets: Array<TVal>): Array<TVal> {
    this.applySpy(targets);
    if (!this.rule) return [...targets];
    return targets.filter((t) => String((t as unknown as { name?: string }).name ?? '').includes(this.rule));
  }
}

describe('the pure helpers of the entity list controls', () => {
  describe('computeFiltered', () => {
    it('Contract 1: returns the original list when filterGroup is undefined and no searchFilter', () => {
      const entities = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
      const result = computeFiltered(entities, undefined, undefined);
      expect(result).toEqual(entities);
      // Reference equality on items — not a copy of items themselves
      expect(result[0]).toBe(entities[0]);
      expect(result[2]).toBe(entities[2]);
    });

    it('Contract 2: returns the original list when filterGroup has only inactive filters', () => {
      const entities = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
      const group = new FakeGroup([new FakeFilter('f1')]);
      const result = computeFiltered(entities, group, undefined);
      expect(result).toEqual(entities);
    });

    it('Contract 3: list shrinks when a filter becomes active', () => {
      const entities = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
      const group = new FakeGroup([new FakeFilter('f1')]);
      // Inactive → full list
      expect(computeFiltered(entities, group, undefined)).toEqual(entities);
      // Activate filter → empty list (FakeGroup.apply returns [] when active)
      group.filters[0].setActive(true);
      expect(computeFiltered(entities, group, undefined)).toEqual([]);
    });

    it('returns the group-narrowed list on every mutation cycle, with exactly one apply() per call', () => {
      const entities = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
      const group = new FakeGroup([new FakeFilter('f1')]);
      const cycles = 10;
      // Simulate `cycles` mutation cycles (each cycle: toggle + recompute via the helper), collecting what the helper actually RETURNED rather than discarding it.
      const observed: Array<Array<{ name: string }>> = [];
      for (let i = 0; i < cycles; i++) {
        group.filters[0].setActive(i % 2 === 0);
        observed.push(computeFiltered(entities, group, undefined));
      }

      // Boundedness — one apply() per computeFiltered call, no recursive or extra calls.
      // Ordered FIRST deliberately: it is the assertion this test used to make ALONE, and running it before the value assertion is what lets a single injected run show that the call count stays satisfied while the value assertion catches the defect.
      // Its expected value is tied to `observed.length`, so it can no longer be the literal-versus-literal comparison it once was.
      expect(group.applySpy).toHaveBeenCalledTimes(observed.length);

      // Independently derived from the fakes' documented semantics, NOT from the loop bound: `FakeGroup.apply` returns [] while any filter is active and a copy of the input otherwise (see :40-43), and the loop activates the filter on even `i`.
      // Do not simplify this back into a comparison against a value the loop itself produced — that is exactly the self-referential `10 === 10` this assertion replaced.
      const expected = Array.from({ length: cycles }, (_, i) => (i % 2 === 0 ? [] : entities));
      expect(observed).toEqual(expected);
    });

    it('chains filterGroup → searchFilter (group runs first, search runs on the result)', () => {
      const entities = [{ name: 'apple' }, { name: 'banana' }, { name: 'cherry' }];
      const group = new FakeGroup([new FakeFilter('f1')]);
      const search = new FakeSearchFilter();
      search.rule = 'an';

      // No active group filter — group passes everything through; search narrows by 'an'
      const result = computeFiltered(entities, group, search);
      expect(group.applySpy).toHaveBeenCalledTimes(1);
      expect(search.applySpy).toHaveBeenCalledTimes(1);
      expect(result.map((e) => e.name)).toEqual(['banana']);
    });

    it('handles undefined searchFilter cleanly (no NPE)', () => {
      const entities = [{ name: 'A' }];
      const group = new FakeGroup([new FakeFilter('f1')]);
      expect(() => computeFiltered(entities, group, undefined)).not.toThrow();
    });
  });

  describe('countActiveFilters', () => {
    it('Contract 5: equals the count of active filters in the group', () => {
      const f1 = new FakeFilter('f1');
      const f2 = new FakeFilter('f2');
      const f3 = new FakeFilter('f3');
      const group = new FakeGroup([f1, f2, f3]);
      expect(countActiveFilters(group)).toBe(0);
      f1.setActive(true);
      expect(countActiveFilters(group)).toBe(1);
      f2.setActive(true);
      expect(countActiveFilters(group)).toBe(2);
      f3.setActive(true);
      expect(countActiveFilters(group)).toBe(3);
      f2.setActive(false);
      expect(countActiveFilters(group)).toBe(2);
    });

    it('returns 0 when filterGroup is undefined', () => {
      expect(countActiveFilters(undefined)).toBe(0);
    });
  });

  describe('listStatus', () => {
    const t = ((key: string, params?: { numShown: number }) =>
      params ? `${key} ${params.numShown}` : key) as unknown as AppContext['t'];

    it.each([
      ['says nothing when all are shown', { numItems: 3, numShown: 3, hasFilters: true }, undefined],
      ['says nothing when there are none to show', { numItems: 0, numShown: 0, hasFilters: true }, undefined],
      [
        'says how many are left',
        { numItems: 3, numShown: 2, hasFilters: true },
        'entityList.controls.showingNumResults 2'
      ],
      [
        'says that the filters leave none',
        { numItems: 3, numShown: 0, hasFilters: true },
        'entityList.controls.noFilterResults'
      ],
      [
        'says that the search finds none when there are no filters',
        { numItems: 3, numShown: 0, hasFilters: false },
        'entityList.controls.noSearchResults'
      ]
    ])('%s', (_, counts, expected) => {
      expect(listStatus({ ...counts, t })).toBe(expected);
    });
  });
});
