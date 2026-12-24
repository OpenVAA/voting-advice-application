/**
 * One page of a described collection's list: the words of each value, the search, the sort by each kind of value and the cut to the page.
 */
import { describe, expect, it } from 'vitest';
import { cellText, rowName } from './cellText';
import { COLLECTION_PAGE_SIZE, collectionListPage } from './collectionPage';
import { NORTH, ROW_1, ROW_2, sampleRows, SAMPLES, SOUTH, VERSION_1 } from './fixtures/sampleCollection';
import type { CellContext } from './cellText';
import type { CollectionQuery } from './collectionDescription';

const context: CellContext = {
  t: (key) => `<${key}>`,
  locale: 'en',
  names: { constituencies: { [NORTH]: { en: 'North' }, [SOUTH]: { en: 'South' } } }
};

function pageOf(query: Partial<CollectionQuery>, rows = sampleRows()) {
  return collectionListPage(SAMPLES, rows, { page: 1, ...query }, context);
}

describe('cellText', () => {
  const [row, bare] = sampleRows();

  it.each([
    ['name', 'Birch'],
    ['note', 'Tall'],
    ['status', '<adminApp.questions.status.visible>'],
    ['moods', '<adminApp.questions.status.visible>'],
    ['active', '<adminApp.collections.editor.yes>'],
    ['seats', '12'],
    ['founded', 'Feb 3, 2020'],
    ['home', 'South'],
    ['regions', 'North, South'],
    ['external_id', 'sample-1']
  ])('writes %s as %s', (key, text) => {
    expect(cellText(SAMPLES, row, key, context)).toBe(text);
  });

  it('writes nothing for an unset value, the id of an unknown row and the words for a row without a name', () => {
    expect(cellText(SAMPLES, bare, 'home', context)).toBe('');
    expect(cellText(SAMPLES, row, 'home', { ...context, names: {} })).toBe(SOUTH);
    expect(rowName(SAMPLES, { ...bare, name: null }, context)).toBe('<adminApp.questions.category.untitled>');
  });
});

describe('collectionListPage', () => {
  it('keeps the stored order, and names only the rows the page refers to', () => {
    expect(pageOf({}).rows.map(({ id }) => id)).toEqual([ROW_1, ROW_2]);
    expect(pageOf({ q: 'alder' }).names).toEqual({ constituencies: {} });
    expect(Object.keys(pageOf({ q: 'birch' }).names.constituencies)).toEqual([SOUTH, NORTH]);
  });

  it.each([
    ['KOIVU', 1],
    ['sample-', 2],
    ['tall', 0]
  ])('searches the name in every locale and the external id: %s finds %i', (q, total) => {
    expect(pageOf({ q })).toMatchObject({ total, stored: 2 });
  });

  it('sorts by words, and puts rows without a value last in both directions', () => {
    const third = { ...sampleRows()[1], id: 'third', seats: 9, name: { en: 'alder 10' } };
    const rows = [...sampleRows(), third];
    function idsBy(column: string, direction: 'ascending' | 'descending') {
      return pageOf({ sort: { column, direction } }, rows).rows.map(({ id }) => id);
    }
    expect(idsBy('name', 'ascending')).toEqual([ROW_2, 'third', ROW_1]);
    expect(idsBy('seats', 'ascending')).toEqual(['third', ROW_1, ROW_2]);
    expect(idsBy('seats', 'descending')).toEqual([ROW_1, 'third', ROW_2]);
  });

  it('cuts the rows to the page', () => {
    const rows = Array.from({ length: COLLECTION_PAGE_SIZE + 1 }, (_, index) => ({
      id: String(index),
      external_id: null,
      updated_at: VERSION_1
    }));
    expect(pageOf({ page: 2 }, rows)).toMatchObject({ rows: [{ id: '50' }], total: 51, pageCount: 2 });
    expect(pageOf({ page: 3 }, rows).rows).toEqual([]);
  });
});
