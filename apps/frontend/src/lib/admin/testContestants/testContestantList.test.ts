/**
 * The page of the list of test candidates and parties that an address asks for.
 *
 * @vitest-environment node
 */
import { expect, it } from 'vitest';
import { TEST_CONTESTANT_LIST_QUERY, testContestantListPage } from './testContestantList';
import type { TestContestantRow } from './testContestantList';

const ROWS: Array<TestContestantRow> = [
  { id: 'o1', name: 'Test Party 10', type: 'organization' },
  { id: 'o2', name: 'Test Party 9', type: 'organization' },
  { id: 'c1', name: 'Ada Test', type: 'candidate' }
];

function idsAt(search: string, rows = ROWS): Array<string> {
  const query = TEST_CONTESTANT_LIST_QUERY.parse(new URLSearchParams(search));
  return testContestantListPage(rows, query, 'en').rows.map(({ id }) => id);
}

it('keeps the given order, and searches, filters and sorts by the address', () => {
  expect(idsAt('')).toEqual(['o1', 'o2', 'c1']);
  expect(idsAt('?q=ADA')).toEqual(['c1']);
  expect(idsAt('?q=aland', [{ id: 'o3', name: 'Åland', type: 'organization' }])).toEqual(['o3']);
  expect(idsAt('?type=organization')).toEqual(['o1', 'o2']);
  expect(idsAt('?type=alliance')).toEqual(['o1', 'o2', 'c1']);
  expect(idsAt('?sort=name')).toEqual(['c1', 'o2', 'o1']);
  expect(idsAt('?sort=-name')).toEqual(['o1', 'o2', 'c1']);
});

it('cuts the list to pages of 50', () => {
  const many = Array.from({ length: 51 }, (_, i): TestContestantRow => ({
    id: `${i}`,
    name: `${i}`,
    type: 'candidate'
  }));
  expect(idsAt('', many)).toHaveLength(50);
  expect(idsAt('?page=2', many)).toEqual(['50']);
  expect(testContestantListPage(many, { page: 1 }, 'en')).toMatchObject({ total: 51, pageCount: 2 });
});
