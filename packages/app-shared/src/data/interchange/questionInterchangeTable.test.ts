/**
 * The table form of the question interchange format: flatten to one row per item and back, through CSV bytes, for every question type and category type, and the coded refusals of a malformed table with the row and column that caused them.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseQuestionInterchange } from './parseQuestionInterchange';
import { flattenQuestionTable, QUESTION_TABLE_FIXED_COLUMNS, unflattenQuestionTable } from './questionInterchangeTable';
import { readCsv, writeCsv } from '../../utils/csv';
import type { QuestionInterchangeParseResult } from './parseQuestionInterchange';
import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';

const fixtureInput = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as unknown;

/** The data of a parse that must succeed. */
function dataOf(result: QuestionInterchangeParseResult): QuestionInterchange {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.data;
}

/** The issues of a parse that must fail. */
function issuesOf(result: QuestionInterchangeParseResult): Array<InterchangeIssue> {
  if (result.success) throw new Error('Expected the table to be refused');
  return result.issues;
}

const fixture = dataOf(parseQuestionInterchange(fixtureInput));

/** A document of the given items. */
function doc(categories: Array<InterchangeCategory>, questions: Array<InterchangeQuestion> = []): QuestionInterchange {
  return { format: 'openvaa-questions', version: 1, question_categories: categories, questions };
}

/** The rows of CSV bytes. */
function rowsOf(bytes: Uint8Array): Array<Array<string>> {
  const result = readCsv(bytes);
  if (!result.success) throw new Error(`Expected readable CSV, got ${result.code}`);
  return result.rows;
}

/** A field quoted as RFC 4180 asks when it holds a quote, a delimiter or a line break. */
function quote(field: string): string {
  return /[",;\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field;
}

/** The rows as a spreadsheet in a Finnish locale might save them: `;` delimiters, LF line ends, no byte order mark. */
function semicolonLfCsv(rows: ReadonlyArray<ReadonlyArray<string>>): Uint8Array {
  return new TextEncoder().encode(rows.map((row) => row.map(quote).join(';') + '\n').join(''));
}

/** Document to table to CSV bytes to table to document. */
function roundTrip(document: QuestionInterchange): QuestionInterchange {
  return dataOf(unflattenQuestionTable(rowsOf(writeCsv(flattenQuestionTable(document)))));
}

/** A small valid table to break in the refusal cases: one category and one question. */
const SMALL = doc(
  [{ external_id: 'c1', name: { en: 'One', fi: 'Yksi' }, category_type: 'opinion', sort_order: 1 }],
  [
    {
      external_id: 'q1',
      type: 'singleChoiceCategorical',
      category: 'c1',
      name: { en: 'Q', fi: 'K' },
      choices: [
        { id: 'a', label: { en: 'A' } },
        { id: 'b', label: { en: 'B' } }
      ],
      draft: false
    }
  ]
);

/** The flattened small table with one cell of a data row replaced. */
function withCell(row: number, column: string, value: string): Array<Array<string>> {
  const rows = flattenQuestionTable(SMALL).map((r) => [...r]);
  const index = rows[0].indexOf(column);
  if (index < 0) throw new Error(`No column ${column}`);
  rows[row][index] = value;
  return rows;
}

describe('flattenQuestionTable', () => {
  it('writes the fixed columns in order around one column per localized field and locale, categories first', () => {
    const rows = flattenQuestionTable(fixture);
    const header = rows[0];
    expect(header.slice(0, 8)).toEqual(QUESTION_TABLE_FIXED_COLUMNS.slice(0, 8));
    expect(header.slice(8, 14)).toEqual(['name.en', 'name.fi', 'short_name.en', 'short_name.fi', 'info.en', 'info.fi']);
    expect(header.slice(14)).toEqual(QUESTION_TABLE_FIXED_COLUMNS.slice(8));
    const kinds = rows.slice(1).map((row) => row[1]);
    expect(kinds).toEqual([
      ...fixture.question_categories.map(() => 'category'),
      ...fixture.questions.map(() => 'question')
    ]);
    expect(rows.slice(1).every((row) => row[0] === '1' && row.length === header.length)).toBe(true);
  });

  it('follows the given locale order and leaves the cells of a locale the document lacks empty', () => {
    const rows = flattenQuestionTable(fixture, { locales: ['fi', 'en', 'sv'] });
    const header = rows[0];
    expect(header.filter((column) => column.startsWith('name.'))).toEqual(['name.fi', 'name.en', 'name.sv']);
    const sv = header.indexOf('name.sv');
    expect(rows.slice(1).every((row) => row[sv] === '')).toBe(true);
  });
});

describe('round trip through CSV bytes', () => {
  for (const question of fixture.questions) {
    it(`round-trips a ${question.type} question`, () => {
      const category = fixture.question_categories.find(({ external_id }) => external_id === question.category);
      if (!category) throw new Error('Fixture question without its category');
      const document = doc([category], [question]);
      expect(roundTrip(document)).toEqual(document);
    });
  }

  for (const category of fixture.question_categories) {
    it(`round-trips a category of type ${category.category_type}`, () => {
      const document = doc([category]);
      expect(roundTrip(document)).toEqual(document);
    });
  }

  it('round-trips the whole fixture, multiline info, custom data, two locales and numeric and string choice ids included', () => {
    expect(roundTrip(fixture)).toEqual(fixture);
  });

  it('round-trips the whole fixture with empty columns for a locale it lacks', () => {
    const rows = flattenQuestionTable(fixture, { locales: ['fi', 'en', 'sv'] });
    expect(dataOf(unflattenQuestionTable(rowsOf(writeCsv(rows))))).toEqual(fixture);
  });

  it('round-trips the whole fixture saved with semicolons and LF line ends', () => {
    const bytes = semicolonLfCsv(flattenQuestionTable(fixture));
    const read = readCsv(bytes);
    expect(read.success && read.delimiter).toBe(';');
    expect(dataOf(unflattenQuestionTable(rowsOf(bytes)))).toEqual(fixture);
  });
});

describe('unflattenQuestionTable cells', () => {
  it('keeps an external id as text and reads an integer and a boolean in any letter case', () => {
    const rows = withCell(2, 'external_id', '007');
    rows[2][rows[0].indexOf('sort_order')] = '007';
    rows[2][rows[0].indexOf('draft')] = 'TRUE';
    const question = dataOf(unflattenQuestionTable(rows)).questions[0];
    expect(question.external_id).toBe('007');
    expect(question.sort_order).toBe(7);
    expect(question.draft).toBe(true);
  });

  it('skips an all-empty row', () => {
    const rows = flattenQuestionTable(SMALL);
    const blank = rows[0].map(() => '');
    expect(dataOf(unflattenQuestionTable([rows[0], blank, ...rows.slice(1), ['']]))).toEqual(SMALL);
  });

  it('accepts rows whose format_version cells are partly empty', () => {
    const rows = withCell(1, 'format_version', '');
    expect(dataOf(unflattenQuestionTable(rows))).toEqual(SMALL);
  });
});

describe('unflattenQuestionTable refusals', () => {
  it('refuses a header without kind with missing_column', () => {
    const rows = flattenQuestionTable(SMALL);
    const index = rows[0].indexOf('kind');
    const without = rows.map((row) => row.filter((_, i) => i !== index));
    expect(issuesOf(unflattenQuestionTable(without))).toContainEqual(
      expect.objectContaining({ code: 'missing_column', column: 'kind' })
    );
  });

  it('refuses an unknown column with unknown_column', () => {
    const rows = flattenQuestionTable(SMALL).map((row, i) => [...row, i === 0 ? 'bogus' : '']);
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'unknown_column', column: 'bogus' })
    );
  });

  it('refuses a column named twice with duplicate_column', () => {
    const rows = flattenQuestionTable(SMALL).map((row, i) => [...row, i === 0 ? 'name.en' : '']);
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'duplicate_column', column: 'name.en' })
    );
  });

  it('refuses a row one cell short with ragged_row', () => {
    const rows = flattenQuestionTable(SMALL).map((row) => [...row]);
    rows[2].pop();
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'ragged_row', row: 2 })
    );
  });

  it('refuses another kind with unknown_kind', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(1, 'kind', 'party')))).toContainEqual(
      expect.objectContaining({ code: 'unknown_kind', row: 1, column: 'kind' })
    );
  });

  it('refuses a question-only cell on a category row with cell_not_allowed_for_kind', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(1, 'type', 'text')))).toContainEqual(
      expect.objectContaining({ code: 'cell_not_allowed_for_kind', row: 1, column: 'type' })
    );
  });

  it('refuses a category-only cell on a question row with cell_not_allowed_for_kind', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(2, 'category_type', 'info')))).toContainEqual(
      expect.objectContaining({ code: 'cell_not_allowed_for_kind', row: 2, column: 'category_type' })
    );
  });

  it('refuses a JSON cell that is not JSON with invalid_json_cell', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(2, 'choices', '[{')))).toContainEqual(
      expect.objectContaining({ code: 'invalid_json_cell', row: 2, column: 'choices' })
    );
  });

  it('refuses a boolean cell other than true or false with invalid_boolean', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(2, 'draft', 'yes')))).toContainEqual(
      expect.objectContaining({ code: 'invalid_boolean', row: 2, column: 'draft' })
    );
  });

  for (const [cell, value] of [
    ['0.5', 0.5],
    ['-1.25', -1.25],
    ['1e-7', 1e-7],
    ['1E3', 1000],
    ['.5', 0.5],
    ['1.0', 1],
    ['007', 7]
  ] as const) {
    it(`reads the sort_order cell ${cell} as ${value}`, () => {
      expect(dataOf(unflattenQuestionTable(withCell(1, 'sort_order', cell))).question_categories[0].sort_order).toBe(
        value
      );
    });
  }

  for (const cell of ['abc', '1e999', 'Infinity', 'NaN', '1,5', '007x', '1.2.3']) {
    it(`refuses the sort_order cell ${cell} with invalid_number`, () => {
      expect(issuesOf(unflattenQuestionTable(withCell(1, 'sort_order', cell)))).toContainEqual(
        expect.objectContaining({ code: 'invalid_number', row: 1, column: 'sort_order' })
      );
    });
  }

  it('refuses the format_version cell 1.5 with invalid_integer', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(1, 'format_version', '1.5')))).toContainEqual(
      expect.objectContaining({ code: 'invalid_integer', row: 1, column: 'format_version' })
    );
  });

  it('round-trips a fractional sort_order through CSV text exactly', () => {
    const document = doc(
      [{ ...SMALL.question_categories[0], sort_order: 0.30000000000000004 }],
      [{ ...SMALL.questions[0], sort_order: -1e-7 }]
    );
    const read = roundTrip(document);
    expect(read).toEqual(document);
    expect(read.question_categories[0].sort_order).toBe(0.30000000000000004);
  });

  it('refuses a table whose format_version cells are all empty with missing_version', () => {
    const rows = withCell(1, 'format_version', '');
    rows[2][0] = '';
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'missing_version', column: 'format_version' })
    );
  });

  it('refuses format_version cells that disagree with mixed_versions', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(2, 'format_version', '2')))).toContainEqual(
      expect.objectContaining({ code: 'mixed_versions', column: 'format_version' })
    );
  });

  it('carries the row and column of a parse issue of a row', () => {
    const uuid = '0e6f3c1a-8a3b-4c5d-9e7f-1a2b3c4d5e6f';
    expect(issuesOf(unflattenQuestionTable(withCell(2, 'category', uuid)))).toContainEqual(
      expect.objectContaining({ code: 'uuid_reference', row: 2, column: 'category' })
    );
  });

  it('carries the localized column of a parse issue of a translation', () => {
    const rows = flattenQuestionTable(SMALL, { locales: ['en', 'fi', 'sv'] }).map((row) => [...row]);
    rows[1][rows[0].indexOf('name.sv')] = 'Ett';
    expect(issuesOf(unflattenQuestionTable(rows, { locales: ['en', 'fi'] }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'name.sv' })
    );
  });
});
