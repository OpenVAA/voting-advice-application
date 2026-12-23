/**
 * The core over a format of its own: two collections described by their fields alone are parsed, written as a table and read back, imported as a patch, mapped from stored rows and turned into `bulk_import` items.
 */

import { describe, expect, it } from 'vitest';
import { bulkImportItems } from './bulkItems';
import { INTERCHANGE_CLEAR_TOKEN } from './clear';
import * as fields from './fields';
import { defineInterchangeCollection, defineInterchangeFormat } from './format';
import { interchangeFromStoredRows } from './fromStoredRows';
import { parseInterchange } from './parse';
import { parseImportJson, parseImportTable } from './parseImport';
import { flattenTable, unflattenTable } from './table';
import { withUnservedText } from './unservedText';

const shelves = defineInterchangeCollection({
  kind: 'shelf',
  key: 'shelves',
  fields: {
    external_id: fields.externalId(),
    title: fields.kept(fields.localized()),
    parent: fields.reference('shelves', 'parent_id')
  }
});
const books = defineInterchangeCollection({
  kind: 'book',
  key: 'books',
  fields: {
    external_id: fields.externalId(),
    author: fields.required(fields.text()),
    title: fields.kept(fields.localized()),
    published: fields.date(),
    pages: fields.integer(),
    on_loan: fields.kept(fields.boolean()),
    shelf: fields.required(fields.reference('shelves', 'shelf_id')),
    genres: fields.referenceList('genres', 'genre_ids'),
    custom_data: fields.object()
  },
  issues: ({ pages }) => (pages === 0 ? [{ code: 'out_of_range', path: ['pages'], params: { minimum: 1 } }] : [])
});
const format = defineInterchangeFormat({
  format: 'test-library',
  version: 2,
  supportedVersions: [1, 2],
  collections: { shelves, books }
});

const document = {
  format: 'test-library',
  version: 2,
  shelves: [
    { external_id: 'top', title: { en: 'Top', fi: 'Ylin' } },
    { external_id: 'low', title: { en: 'Low' }, parent: 'top' }
  ],
  books: [
    {
      external_id: 'b1',
      author: '=Ann',
      title: { en: 'One' },
      published: '2027-03-15',
      pages: 12,
      on_loan: false,
      shelf: 'low',
      genres: ['g1', 'g2'],
      custom_data: { note: { a: 1 } }
    }
  ]
};
const options = { locales: ['en', 'fi'] };

/** The codes and paths of a refused parse. */
function issuesOf(input: unknown): Array<[string, string]> {
  const result = parseInterchange(format, input, options);
  return result.success ? [] : result.issues.map(({ code, path }) => [code, path.join('.')]);
}

describe('a format described by its fields', () => {
  it('accepts its own documents, of every supported version', () => {
    expect(parseInterchange(format, document, options)).toEqual({ success: true, data: document });
    expect(issuesOf({ ...document, version: 1 })).toEqual([]);
    expect(issuesOf({ ...document, version: 3 })).toEqual([['unsupported_version', 'version']]);
  });

  it('refuses what a field does not hold, an id column of a reference and what the collection itself refuses', () => {
    const [book] = document.books;
    expect(
      issuesOf({
        ...document,
        books: [{ ...book, published: '15.3.2027', pages: 1.5, shelf_id: 'x' }]
      })
    ).toEqual([
      ['invalid_format', 'books.0.published'],
      ['invalid_type', 'books.0.pages'],
      ['forbidden_key', 'books.0.shelf_id']
    ]);
    expect(issuesOf({ ...document, books: [{ ...book, pages: 0 }] })).toEqual([['out_of_range', 'books.0.pages']]);
    expect(issuesOf({ ...document, books: [{ ...book, genres: ['g1', 'g1'] }] })).toEqual([
      ['duplicate_reference', 'books.0.genres.1']
    ]);
  });

  it('orders the columns of its table by codec and reads the table back to the same document', () => {
    const rows = flattenTable(format, document, options);
    expect(rows[0]).toEqual([
      ...['format_version', 'kind', 'external_id', 'parent', 'author', 'published', 'pages', 'on_loan', 'shelf'],
      ...['title.en', 'title.fi', 'genres', 'custom_data']
    ]);
    expect(rows.slice(1).map(([, kind]) => kind)).toEqual(['shelf', 'shelf', 'book']);
    expect(unflattenTable(format, rows, options)).toEqual({ success: true, data: document, notices: [] });
    const expanded = flattenTable(format, document, { ...options, expansion: 'all' });
    expect(expanded[0]).toContain('custom_data.note.a');
    expect(unflattenTable(format, expanded, options)).toEqual({ success: true, data: document, notices: [] });
  });

  it('refuses a filled cell of a column the row’s collection lacks', () => {
    const result = unflattenTable(
      format,
      [
        ['format_version', 'kind', 'external_id', 'author'],
        ['2', 'shelf', 'top', 'Ann']
      ],
      options
    );
    expect(result).toEqual({
      success: false,
      issues: [{ code: 'cell_not_allowed_for_kind', path: [], row: 1, column: 'author', params: { kind: 'shelf' } }]
    });
  });

  it('reads an import that clears what may be cleared and refuses the token elsewhere', () => {
    const token = INTERCHANGE_CLEAR_TOKEN;
    const json = parseImportJson(
      format,
      { ...document, shelves: [{ external_id: 'low', parent: token }], books: [{ external_id: 'b1', author: token }] },
      options
    );
    expect(json).toMatchObject({
      success: true,
      patch: { format_version: 2, shelves: [{ item: { external_id: 'low', parent: token } }], books: [] },
      issues: [{ code: 'clear_required', path: ['books', 0, 'author'] }]
    });
    const table = parseImportTable(
      format,
      [
        ['format_version', 'kind', 'external_id', 'pages'],
        ['2', 'book', 'b1', '40']
      ],
      options
    );
    expect(table).toMatchObject({
      success: true,
      patch: { books: [{ item: { external_id: 'b1', pages: 40 }, source: { row: 1, columns: { pages: 'pages' } } }] }
    });
    expect(json.success && format.importSchema.safeParse(json.patch).success).toBe(true);
  });

  it('maps stored rows through the ids of its own and of other collections, and items back to references', () => {
    const rows = {
      shelves: [
        { id: 's1', external_id: 'top', title: { en: 'Top', sv: 'Topp' }, parent_id: null },
        { id: 's2', external_id: 'low', title: { en: 'Low' }, parent_id: 's1' }
      ],
      books: [{ id: 'k1', external_id: 'b1', author: 'Ann', title: null, shelf_id: 's2', genre_ids: ['i1'] }]
    };
    const result = interchangeFromStoredRows(format, {
      rows,
      externalIds: { genres: new Map([['i1', 'g1']]) },
      unservedLocales: 'drop',
      ...options
    });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    expect(result.data.shelves).toEqual([
      { external_id: 'top', title: { en: 'Top' } },
      { external_id: 'low', title: { en: 'Low' }, parent: 'top' }
    ]);
    expect(result.data.books).toEqual([{ external_id: 'b1', author: 'Ann', shelf: 'low', genres: ['g1'] }]);
    expect(result.unservedLocales).toEqual(['sv']);

    const items = bulkImportItems(format, result.data);
    expect(items.shelves[1]).toEqual({ external_id: 'low', title: { en: 'Low' }, parent: { external_id: 'top' } });
    expect(items.books[0].genres).toEqual([{ external_id: 'g1' }]);
    expect(withUnservedText(format, items, result.unservedText, 'en').shelves[0].title).toEqual({
      en: 'Top',
      sv: 'Topp'
    });
  });

  it('reports a reference to a row it cannot name', () => {
    expect(
      interchangeFromStoredRows(format, {
        rows: { shelves: [{ id: 's1', external_id: 'top', parent_id: 'gone' } as never], books: [] }
      })
    ).toEqual({
      success: false,
      issues: [{ code: 'unresolved_reference', path: ['shelves', 0, 'parent'], params: { id: 'gone' } }]
    });
  });

  it('refuses a description whose table leaves out a column', () => {
    expect(() =>
      defineInterchangeFormat({
        format: 'x',
        version: 1,
        collections: { shelves },
        columns: { leading: [], trailing: [] }
      })
    ).toThrow(/leaves out the column external_id/);
  });
});
