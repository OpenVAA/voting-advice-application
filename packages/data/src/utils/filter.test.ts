import { describe, expect, test } from 'vitest';
import { effectiveFiltersApplyToIds, filtersApplyToIds, match } from '../internal';

describe('filter', () => {
  test('Missing filter should return true', () => {
    expect(match({})).toBe(true);
  });
  test('Undefined filter should return true', () => {
    expect(match({ filter: undefined, target: 1 })).toBe(true);
  });
  test('Empty array filter should return true', () => {
    expect(match({ filter: [], target: 1 })).toBe(true);
  });
  test('Missing target should return false', () => {
    expect(match({ filter: 1, target: undefined })).toBe(false);
  });
  test('Empty array target should return false', () => {
    expect(match({ filter: 1, target: [] })).toBe(false);
  });
  test('Exact match should return true', () => {
    expect(match({ filter: 1, target: 1 })).toBe(true);
  });
  test('Unit array and single items should be equal (array first)', () => {
    expect(match({ filter: [1], target: 1 })).toBe(true);
  });
  test('Unit array and single items should be equal (item first)', () => {
    expect(match({ filter: 1, target: [1] })).toBe(true);
  });
  test('Single filter and multiple targets', () => {
    expect(match({ filter: 1, target: [1, 2, 3] })).toBe(true);
  });
  test('Multiple filters and single target', () => {
    expect(match({ filter: [1, 2, 3], target: 1 })).toBe(true);
  });
  test('Multiple filters and multiple targets', () => {
    expect(match({ filter: [1, 2, 3], target: [1, 2, 3] })).toBe(true);
  });
  test('No match should return false (single item)', () => {
    expect(match({ filter: 5, target: [1, 2, 3] })).toBe(false);
  });
  test('No match should return false (multiple items)', () => {
    expect(match({ filter: [4, 5], target: [1, 2, 3] })).toBe(false);
  });
  test('Exact match should return true (string)', () => {
    expect(match({ filter: 'a', target: 'a' })).toBe(true);
  });
  test('No match should return false (string)', () => {
    expect(match({ filter: 'd', target: ['a', 'b', 'c'] })).toBe(false);
  });
  test('Similar objects should return false if not the same object', () => {
    const a = {};
    const b = {};
    expect(match({ filter: [a], target: [b] })).toBe(false);
  });
});

describe('filtersApplyToIds', () => {
  const filters = { electionIds: ['e1'], constituencyIds: ['c1', 'c2'], entityType: ['candidate' as const] };
  test('checks only the targets given', () => {
    expect(filtersApplyToIds(filters, {})).toBe(true);
    expect(filtersApplyToIds(filters, { electionIds: 'e1', constituencyIds: ['c2'] })).toBe(true);
    expect(filtersApplyToIds(filters, { electionIds: 'e2' })).toBe(false);
    expect(filtersApplyToIds(filters, { entityType: 'organization' })).toBe(false);
  });
});

describe('effectiveFiltersApplyToIds', () => {
  test('applies the intersection of the category and question filters', () => {
    const category = { electionIds: ['e1', 'e2'] };
    expect(effectiveFiltersApplyToIds({ category, question: { electionIds: ['e2'] } }, { electionIds: 'e2' })).toBe(
      true
    );
    expect(effectiveFiltersApplyToIds({ category, question: { electionIds: ['e2'] } }, { electionIds: 'e1' })).toBe(
      false
    );
  });
  test('applies to nothing when a dimension shares no value', () => {
    expect(
      effectiveFiltersApplyToIds(
        { category: { entityType: ['candidate'] }, question: { entityType: ['alliance'] } },
        {}
      )
    ).toBe(false);
  });
});
