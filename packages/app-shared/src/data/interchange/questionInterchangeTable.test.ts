/**
 * The table form of the question interchange format: flatten to one row per item and back, through CSV bytes, for every question type and category type, and the coded refusals of a malformed table with the row and column that caused them.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INTERCHANGE_CLEAR_TOKEN } from './core/clear';
import { flattenTable, readTableRows } from './core/table';
import { parseQuestionInterchange, unflattenQuestionTable } from './questionInterchange';
import { QUESTION_FORMAT } from './questionInterchange.schema';
import { readCsv, writeCsv } from '../../utils/csv';
import type { InterchangeIssue } from './core/errors';
import type { TableExpansion, TableNotice, TableRowRead, TableRowsResult } from './core/table';
import type { QuestionInterchangeParseResult, QuestionTableParseResult } from './questionInterchange';
import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';

const fixtureInput = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as unknown;

/** The data of a parse that must succeed. */
function dataOf(result: QuestionInterchangeParseResult): QuestionInterchange {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.data;
}

/** The notices of a table read that must succeed. */
function noticesOf(result: QuestionTableParseResult): Array<TableNotice> {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.notices;
}

/** The row reads of a patch read that must succeed. */
function readsOf(result: TableRowsResult): Array<TableRowRead> {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.rows;
}

/** The issues of a row read that must fail. */
function readIssuesOf(result: TableRowsResult): Array<InterchangeIssue> {
  if (result.success) throw new Error('Expected the table to be refused');
  return result.issues;
}

/** The bytes of a fixture file. */
function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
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

/** Document to table to CSV bytes to table to document, under an expansion. */
function roundTrip(document: QuestionInterchange, expansion?: TableExpansion): QuestionInterchange {
  return dataOf(unflattenQuestionTable(rowsOf(writeCsv(flattenTable(QUESTION_FORMAT, document, { expansion })))));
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
  const rows = flattenTable(QUESTION_FORMAT, SMALL).map((r) => [...r]);
  const index = rows[0].indexOf(column);
  if (index < 0) throw new Error(`No column ${column}`);
  rows[row][index] = value;
  return rows;
}

describe('flattenTable', () => {
  it('Default layout: writes the fixed columns in order around one column per localized field and locale, choice labels after choices, categories first', () => {
    const rows = flattenTable(QUESTION_FORMAT, fixture);
    const header = rows[0];
    expect(header.slice(0, 8)).toEqual(QUESTION_FORMAT.table.leading);
    expect(header.slice(8, 14)).toEqual(['name.en', 'name.fi', 'short_name.en', 'short_name.fi', 'info.en', 'info.fi']);
    expect(header.slice(14).filter((column) => !column.startsWith('choices.'))).toEqual(QUESTION_FORMAT.table.trailing);
    const choices = header.indexOf('choices');
    const labelColumns = header.filter((column) => column.startsWith('choices.'));
    expect(header.slice(choices + 1, choices + 1 + labelColumns.length)).toEqual(labelColumns);
    expect(labelColumns.slice(0, 4)).toEqual([
      'choices.1.label.en',
      'choices.1.label.fi',
      'choices.2.label.en',
      'choices.2.label.fi'
    ]);
    expect(labelColumns).not.toContain('choices.third.label.en');
    const kinds = rows.slice(1).map((row) => row[1]);
    expect(kinds).toEqual([
      ...fixture.question_categories.map(() => 'category'),
      ...fixture.questions.map(() => 'question')
    ]);
    expect(rows.slice(1).every((row) => row[0] === '1' && row.length === header.length)).toBe(true);
  });

  it('follows the given locale order and leaves the cells of a locale the document lacks empty', () => {
    const rows = flattenTable(QUESTION_FORMAT, fixture, { locales: ['fi', 'en', 'sv'] });
    const header = rows[0];
    expect(header.filter((column) => column.startsWith('name.'))).toEqual(['name.fi', 'name.en', 'name.sv']);
    const sv = header.indexOf('name.sv');
    expect(rows.slice(1).every((row) => row[sv] === '')).toBe(true);
  });
});

describe('the expansion', () => {
  const LIKERT = doc(
    [{ external_id: 'c1', name: { en: 'One' }, category_type: 'opinion', color: { normal: '#000' } }],
    [
      {
        external_id: 'q1',
        type: 'singleChoiceOrdinal',
        category: 'c1',
        name: { en: 'Q' },
        choices: [{ id: '1', label: { en: 'Agree' }, normalizableValue: 1 }],
        custom_data: { infoSections: { en: [{ title: 'T' }] }, video: { url: 'u' } },
        settings: { min: 1 }
      }
    ]
  );

  /** The cell of a column on a data row. */
  function cellOf(rows: Array<Array<string>>, row: number, column: string): string {
    const index = rows[0].indexOf(column);
    if (index < 0) throw new Error(`No column ${column}`);
    return rows[row][index];
  }

  it('Default writes choice ids, order and normalizableValue in the cell and one label column per locale, empty ones included', () => {
    const rows = flattenTable(QUESTION_FORMAT, LIKERT, { locales: ['en', 'fi'] });
    expect(cellOf(rows, 2, 'choices')).toBe('[{"id":"1","normalizableValue":1}]');
    expect(cellOf(rows, 2, 'choices.1.label.en')).toBe('Agree');
    expect(cellOf(rows, 2, 'choices.1.label.fi')).toBe('');
    expect(rows[0]).toContain('name.fi');
    expect(rows[0].some((column) => /^(custom_data|settings|color)\./.test(column))).toBe(false);
    expect(rows[0]).not.toContain('choices.1.normalizableValue');
  });

  it('None writes each localized field and choices as one JSON cell, and no localized or dotted column', () => {
    const rows = flattenTable(QUESTION_FORMAT, LIKERT, { locales: ['en', 'fi'], expansion: 'none' });
    expect(rows[0].filter((column) => column.includes('.'))).toEqual([]);
    expect(rows[0].slice(8, 11)).toEqual(['name', 'short_name', 'info']);
    expect(cellOf(rows, 2, 'name')).toBe('{"en":"Q"}');
    expect(cellOf(rows, 2, 'short_name')).toBe('');
    expect(cellOf(rows, 2, 'choices')).toBe('[{"id":"1","label":{"en":"Agree"},"normalizableValue":1}]');
  });

  it('All expands custom_data, settings, color and every choice key into dotted columns holding JSON values', () => {
    const rows = flattenTable(QUESTION_FORMAT, LIKERT, { locales: ['en', 'fi'], expansion: 'all' });
    expect(cellOf(rows, 2, 'choices')).toBe('[{"id":"1"}]');
    expect(cellOf(rows, 2, 'choices.1.normalizableValue')).toBe('1');
    expect(cellOf(rows, 2, 'custom_data')).toBe('');
    expect(cellOf(rows, 2, 'custom_data.infoSections.en')).toBe('[{"title":"T"}]');
    expect(cellOf(rows, 2, 'custom_data.video.url')).toBe('"u"');
    expect(cellOf(rows, 2, 'settings.min')).toBe('1');
    expect(cellOf(rows, 1, 'color.normal')).toBe('"#000"');
    const header = rows[0];
    expect(header.indexOf('custom_data.infoSections.en')).toBe(header.indexOf('custom_data') + 1);
    expect(header.indexOf('settings.min')).toBe(header.indexOf('settings') + 1);
    expect(header.indexOf('color.normal')).toBe(header.indexOf('color') + 1);
  });

  it.each(['default', 'all', 'none'] as const)(
    'keeps the labels of a question whose choice ids 1 and "1" collide in the cell (%s)',
    (expansion) => {
      const colliding = doc(
        [{ external_id: 'c1', category_type: 'opinion' }],
        [
          {
            external_id: 'q1',
            type: 'singleChoiceCategorical',
            category: 'c1',
            choices: [
              { id: '1', label: { en: 'Number' } },
              { id: '1', label: { en: 'Text' } }
            ]
          }
        ]
      );
      const rows = flattenTable(QUESTION_FORMAT, colliding, { locales: ['en'], expansion });
      expect(rows[0].filter((column) => column.startsWith('choices.'))).toEqual([]);
      expect(JSON.parse(cellOf(rows, 2, 'choices'))).toEqual(colliding.questions[0].choices);
    }
  );

  it('makes the choice-label header the union of choice ids in first-seen order, empty on a category row', () => {
    const two = doc(
      [{ external_id: 'c1', category_type: 'opinion' }],
      [
        {
          external_id: 'q1',
          type: 'singleChoiceCategorical',
          category: 'c1',
          choices: [
            { id: 'b', label: { en: 'B' } },
            { id: 'a', label: { en: 'A' } }
          ]
        },
        {
          external_id: 'q2',
          type: 'singleChoiceCategorical',
          category: 'c1',
          choices: [
            { id: 'a', label: { en: 'A2' } },
            { id: 'c', label: { en: 'C' } }
          ],
          settings: { x: true }
        }
      ]
    );
    const rows = flattenTable(QUESTION_FORMAT, two, { locales: ['en'], expansion: 'all' });
    expect(rows[0].filter((column) => column.startsWith('choices.'))).toEqual([
      'choices.b.label.en',
      'choices.a.label.en',
      'choices.c.label.en'
    ]);
    expect(cellOf(rows, 2, 'choices.c.label.en')).toBe('');
    expect(cellOf(rows, 3, 'choices.a.label.en')).toBe('A2');
    expect(cellOf(rows, 1, 'choices.a.label.en')).toBe('');
    expect(cellOf(rows, 1, 'settings.x')).toBe('');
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

  it('round-trips the whole fixture, multiline info, custom data, two locales and numeric-looking choice ids included', () => {
    expect(roundTrip(fixture)).toEqual(fixture);
  });

  it('round-trips the whole fixture with empty columns for a locale it lacks', () => {
    const rows = flattenTable(QUESTION_FORMAT, fixture, { locales: ['fi', 'en', 'sv'] });
    expect(dataOf(unflattenQuestionTable(rowsOf(writeCsv(rows))))).toEqual(fixture);
  });

  it('round-trips the whole fixture saved with semicolons and LF line ends', () => {
    const bytes = semicolonLfCsv(flattenTable(QUESTION_FORMAT, fixture));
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
    const rows = flattenTable(QUESTION_FORMAT, SMALL);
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
    const rows = flattenTable(QUESTION_FORMAT, SMALL);
    const index = rows[0].indexOf('kind');
    const without = rows.map((row) => row.filter((_, i) => i !== index));
    expect(issuesOf(unflattenQuestionTable(without))).toContainEqual(
      expect.objectContaining({ code: 'missing_column', column: 'kind' })
    );
  });

  it('refuses an unknown column with unknown_column', () => {
    const rows = flattenTable(QUESTION_FORMAT, SMALL).map((row, i) => [...row, i === 0 ? 'bogus' : '']);
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'unknown_column', column: 'bogus' })
    );
  });

  it('refuses a column named twice with duplicate_column', () => {
    const rows = flattenTable(QUESTION_FORMAT, SMALL).map((row, i) => [...row, i === 0 ? 'name.en' : '']);
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'duplicate_column', column: 'name.en' })
    );
  });

  it('refuses a row one cell short with ragged_row', () => {
    const rows = flattenTable(QUESTION_FORMAT, SMALL).map((row) => [...row]);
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
    const rows = flattenTable(QUESTION_FORMAT, SMALL, { locales: ['en', 'fi', 'sv'] }).map((row) => [...row]);
    rows[1][rows[0].indexOf('name.sv')] = 'Ett';
    expect(issuesOf(unflattenQuestionTable(rows, { locales: ['en', 'fi'] }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'name.sv' })
    );
  });
});

describe('formula neutralisation', () => {
  const FORMULAS = doc(
    [{ ...SMALL.question_categories[0] }],
    [
      {
        ...SMALL.questions[0],
        external_id: '+1',
        name: { en: '=HYPERLINK("x")', fi: 'K' },
        info: { fi: "'quoted" },
        subtype: '-x'
      }
    ]
  );

  it('prefixes one apostrophe to every text cell that starts with a formula trigger', () => {
    const rows = flattenTable(QUESTION_FORMAT, FORMULAS);
    function cell(column: string): string {
      return rows[2][rows[0].indexOf(column)];
    }
    expect(cell('name.en')).toBe('\'=HYPERLINK("x")');
    expect(cell('info.fi')).toBe("'quoted");
    expect(cell('subtype')).toBe("'-x");
    expect(cell('external_id')).toBe("'+1");
  });

  it('reads the escaped cells back to the original document, in both modes', () => {
    expect(roundTrip(FORMULAS)).toEqual(FORMULAS);
    const rows = rowsOf(writeCsv(flattenTable(QUESTION_FORMAT, FORMULAS)));
    const { item } = readsOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch' }))[1];
    expect(item).toMatchObject({
      external_id: '+1',
      name: FORMULAS.questions[0].name,
      info: { fi: "'quoted" },
      subtype: '-x'
    });
  });

  it('exports a stored text equal to the clear token escaped and reads it back as text in both modes', () => {
    const stored = doc([{ ...SMALL.question_categories[0], info: { en: INTERCHANGE_CLEAR_TOKEN } }]);
    const rows = flattenTable(QUESTION_FORMAT, stored);
    expect(rows[1][rows[0].indexOf('info.en')]).toBe("'#CLEAR");
    expect(dataOf(unflattenQuestionTable(rows))).toEqual(stored);
    expect(readsOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch' }))[0].item.info).toEqual({
      en: INTERCHANGE_CLEAR_TOKEN
    });
  });
});

describe('the clear token in a cell', () => {
  /** The small table in three locales with one cell of a data row replaced. */
  function withSvCell(row: number, column: string, value: string): Array<Array<string>> {
    const rows = flattenTable(QUESTION_FORMAT, SMALL, { locales: ['en', 'fi', 'sv'] }).map((r) => [...r]);
    rows[row][rows[0].indexOf(column)] = value;
    return rows;
  }

  it('reads the token as the value of its key in patch mode', () => {
    const reads = readsOf(readTableRows(QUESTION_FORMAT, withSvCell(1, 'info.sv', '#CLEAR'), { mode: 'patch' }));
    expect(reads[0].item.info).toEqual({ sv: INTERCHANGE_CLEAR_TOKEN });
  });

  it('reads the token in a JSON column before parsing the cell as JSON in patch mode', () => {
    const reads = readsOf(readTableRows(QUESTION_FORMAT, withSvCell(1, 'color', '#CLEAR'), { mode: 'patch' }));
    expect(reads[0].item.color).toBe(INTERCHANGE_CLEAR_TOKEN);
    expect(reads[0].columns.color).toBe('color');
  });

  it.each(['#clear', ' #CLEAR', '#CLEAR '])('refuses the near miss %j with near_clear_token in patch mode', (cell) => {
    expect(
      readIssuesOf(readTableRows(QUESTION_FORMAT, withSvCell(1, 'info.sv', cell), { mode: 'patch' }))
    ).toContainEqual({
      code: 'near_clear_token',
      path: [],
      row: 1,
      column: 'info.sv',
      params: { token: INTERCHANGE_CLEAR_TOKEN }
    });
  });

  it('refuses the token with clear_not_allowed in document mode', () => {
    expect(issuesOf(unflattenQuestionTable(withSvCell(1, 'info.sv', '#CLEAR')))).toContainEqual(
      expect.objectContaining({ code: 'clear_not_allowed', row: 1, column: 'info.sv' })
    );
    expect(issuesOf(unflattenQuestionTable(withSvCell(2, 'subtype', '#CLEAR')))).toContainEqual(
      expect.objectContaining({ code: 'clear_not_allowed', row: 2, column: 'subtype' })
    );
  });
});

describe('decimal commas', () => {
  it('reads the Nordic Excel fixture in patch mode, with a decimalComma notice', () => {
    const bytes = fixtureBytes('nordicExcel.csv');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const read = readCsv(bytes);
    if (!read.success) throw new Error(read.code);
    expect(read.delimiter).toBe(';');
    const result = readTableRows(QUESTION_FORMAT, read.rows, {
      mode: 'patch',
      delimiter: read.delimiter,
      locales: ['en', 'fi']
    });
    const questions = readsOf(result).filter(({ kind }) => kind === 'question');
    expect(questions.map(({ item }) => item.sort_order)).toEqual([2.5, 3]);
    expect(questions[0].item.choices).toHaveLength(2);
    expect(questions[1].item.info).toEqual({ fi: 'Ensimmäinen rivi;\nToinen rivi.' });
    expect(result.success && result.notices).toEqual([
      { code: 'decimalComma', row: 2, column: 'sort_order', params: { value: '2,5', number: 2.5 } }
    ]);
  });

  it('splits an unquoted decimal comma in a comma file into two cells, ragged_row', () => {
    const text =
      'format_version,kind,external_id,category_type,sort_order,name.en\r\n1,category,c1,opinion,2,5,One\r\n';
    const read = readCsv(new TextEncoder().encode(text));
    if (!read.success) throw new Error(read.code);
    expect(
      readIssuesOf(readTableRows(QUESTION_FORMAT, read.rows, { mode: 'patch', delimiter: read.delimiter }))
    ).toContainEqual(expect.objectContaining({ code: 'ragged_row', row: 1 }));
  });

  it('refuses a decimal comma in a number cell unless the file is semicolon-delimited', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(1, 'sort_order', '2,5'), { delimiter: ',' }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_number', row: 1, column: 'sort_order' })
    );
  });

  it('refuses a date-like sort order 2.5.2026 with invalid_number in a semicolon file', () => {
    expect(
      readIssuesOf(
        readTableRows(QUESTION_FORMAT, withCell(1, 'sort_order', '2.5.2026'), { mode: 'patch', delimiter: ';' })
      )
    ).toContainEqual(expect.objectContaining({ code: 'invalid_number', row: 1, column: 'sort_order' }));
  });
});

describe('unserved locales', () => {
  const rows = flattenTable(QUESTION_FORMAT, SMALL, { locales: ['en', 'fi', 'sv'] }).map((r) => [...r]);
  rows[1][rows[0].indexOf('name.sv')] = 'Ett';
  rows[1][rows[0].indexOf('info.sv')] = 'Info';

  it('drops the cells of a known but unserved locale in patch mode, with one file-level notice', () => {
    const result = readTableRows(QUESTION_FORMAT, rows, { mode: 'patch', locales: ['en', 'fi'] });
    expect(readsOf(result)[0].item.name).toEqual({ en: 'One', fi: 'Yksi' });
    expect(result.success && result.notices).toEqual([{ code: 'unservedLocales', params: { languages: ['sv'] } }]);
  });

  it('keeps refusing it with invalid_locale in document mode', () => {
    expect(issuesOf(unflattenQuestionTable(rows, { locales: ['en', 'fi'] }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'name.sv' })
    );
  });

  it('refuses a language code no locale knows with invalid_locale in patch mode too', () => {
    const unknown = flattenTable(QUESTION_FORMAT, SMALL).map((row, i) => [...row, i === 0 ? 'name.xx' : 'X']);
    expect(readIssuesOf(readTableRows(QUESTION_FORMAT, unknown, { mode: 'patch' }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'name.xx' })
    );
  });

  it('answers no notices in document mode', () => {
    expect(noticesOf(unflattenQuestionTable(flattenTable(QUESTION_FORMAT, SMALL)))).toEqual([]);
  });
});

describe('the spreadsheet pitfalls fixture', () => {
  const read = readCsv(fixtureBytes('spreadsheetPitfalls.csv'));
  if (!read.success) throw new Error(read.code);

  it('refuses its near-miss token cell with near_clear_token in patch mode', () => {
    expect(
      readIssuesOf(readTableRows(QUESTION_FORMAT, read.rows, { mode: 'patch', delimiter: read.delimiter }))
    ).toEqual([
      {
        code: 'near_clear_token',
        path: [],
        row: 2,
        column: 'info.en',
        params: { token: INTERCHANGE_CLEAR_TOKEN }
      }
    ]);
  });

  it('keeps its ids and its unescaped formula as text once the near miss is gone', () => {
    const rows = read.rows.map((row) => [...row]);
    rows[2][rows[0].indexOf('info.en')] = '';
    const reads = readsOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch', delimiter: read.delimiter }));
    expect(reads[0].item.external_id).toBe('007');
    expect(reads[1].item.external_id).toBe('1.23E+15');
    expect(reads[1].item.name).toEqual({ en: '=1+1', fi: 'Kaava' });
  });
});

describe('every expansion round-trips through CSV bytes', () => {
  /** A fixture question whose custom_data also carries keys an admin job writes. */
  function withJobKeys(question: InterchangeQuestion): InterchangeQuestion {
    return {
      ...question,
      custom_data: {
        ...question.custom_data,
        infoSections: {
          en: [{ title: 'From a job', content: 'Generated.' }],
          fi: [{ title: 'Työstä', content: 'Tuotettu.' }]
        },
        terms: { en: [{ triggers: ['tax'], title: 'Tax', content: 'A levy.' }] },
        'odd.key': { empty: {} }
      }
    };
  }

  for (const expansion of ['default', 'all', 'none'] as const) {
    for (const question of fixture.questions) {
      it(`round-trips a ${question.type} question with job keys under ${expansion}`, () => {
        const category = fixture.question_categories.find(({ external_id }) => external_id === question.category);
        if (!category) throw new Error('Fixture question without its category');
        const document = doc([category], [withJobKeys(question)]);
        expect(roundTrip(document, expansion)).toEqual(document);
      });
    }

    it(`round-trips the whole fixture under ${expansion}`, () => {
      expect(roundTrip(fixture, expansion)).toEqual(fixture);
    });
  }

  it('reads a table in the layout without dotted columns, labels inside the choices cell', () => {
    const rows = flattenTable(QUESTION_FORMAT, fixture).map((row) => [...row]);
    const header = rows[0];
    const keep = header.map((column) => !column.startsWith('choices.'));
    const choices = header.indexOf('choices');
    fixture.questions.forEach((question, index) => {
      const row = rows[fixture.question_categories.length + 1 + index];
      row[choices] = question.choices ? JSON.stringify(question.choices) : '';
    });
    const legacy = rows.map((row) => row.filter((_, index) => keep[index]));
    expect(legacy[0].some((column) => column.startsWith('choices.'))).toBe(false);
    expect(dataOf(unflattenQuestionTable(rowsOf(writeCsv(legacy))))).toEqual(fixture);
  });
});

describe('dotted columns read', () => {
  /** The small table with extra columns appended, the given cells on the question row and empty cells elsewhere. */
  function withColumns(
    cells: Record<string, string>,
    base = flattenTable(QUESTION_FORMAT, SMALL, { expansion: 'none' })
  ) {
    const columns = Object.keys(cells);
    return base.map((row, index) => [
      ...row,
      ...columns.map((column) => (index === 0 ? column : index === 2 ? cells[column] : ''))
    ]);
  }

  it('folds choice labels into the choice of the same String(id)', () => {
    const rows = withColumns({ 'choices.a.label.fi': 'Ä' });
    expect(dataOf(unflattenQuestionTable(rows)).questions[0].choices?.[0].label).toEqual({ en: 'A', fi: 'Ä' });
  });

  it('refuses a label for a choice id the row lacks with unknown_choice_id, and ignores an empty such cell', () => {
    expect(issuesOf(unflattenQuestionTable(withColumns({ 'choices.x.label.en': 'X' })))).toEqual([
      { code: 'unknown_choice_id', path: [], row: 2, column: 'choices.x.label.en', params: { id: 'x' } }
    ]);
    expect(dataOf(unflattenQuestionTable(withColumns({ 'choices.x.label.en': '' })))).toEqual(SMALL);
  });

  it('refuses a label the choices cell gives differently with conflicting_value, in both modes', () => {
    const rows = withColumns({ 'choices.a.label.en': 'Other' });
    const issue = {
      code: 'conflicting_value',
      path: [],
      row: 2,
      column: 'choices.a.label.en',
      params: { column: 'choices.a.label.en', cell: 'choices', path: 'choices.a.label.en' }
    };
    expect(issuesOf(unflattenQuestionTable(rows))).toEqual([issue]);
    expect(readIssuesOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch' }))).toEqual([issue]);
    expect(dataOf(unflattenQuestionTable(withColumns({ 'choices.a.label.en': 'A' })))).toEqual(SMALL);
  });

  it('refuses a custom_data value its JSON cell gives differently with conflicting_value, in both modes', () => {
    const fixed = withColumns({ 'custom_data.a': '1' });
    fixed[2][fixed[0].indexOf('custom_data')] = '{"a":2}';
    const expected = expect.objectContaining({ code: 'conflicting_value', row: 2, column: 'custom_data.a' });
    expect(issuesOf(unflattenQuestionTable(fixed))).toContainEqual(expected);
    expect(readIssuesOf(readTableRows(QUESTION_FORMAT, fixed, { mode: 'patch' }))).toContainEqual(expected);
    fixed[2][fixed[0].indexOf('custom_data')] = '{"a":1,"b":true}';
    expect(dataOf(unflattenQuestionTable(fixed)).questions[0].custom_data).toEqual({ a: 1, b: true });
  });

  it('refuses a choice column on a row whose cell holds two choices sharing its String(id)', () => {
    const rows = withColumns({ 'choices.1.label.en': 'One' });
    rows[2][rows[0].indexOf('choices')] = '[{"id":1,"label":{"en":"A"}},{"id":"1","label":{"en":"B"}}]';
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'conflicting_value', row: 2, column: 'choices.1.label.en' })
    );
  });

  it.each(['choices.a.label.en', 'settings.min'])(
    'refuses %s on a category row with cell_not_allowed_for_kind',
    (column) => {
      const rows = withColumns({ [column]: '' });
      rows[1][rows[0].indexOf(column)] = column === 'settings.min' ? '1' : 'A';
      expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
        expect.objectContaining({ code: 'cell_not_allowed_for_kind', row: 1, column })
      );
    }
  );

  it('accepts every dotted header in the ragged and unknown-column checks', () => {
    const rows = withColumns({
      'choices.a.normalizableValue': '',
      'custom_data.x.y': '',
      'settings.min': '',
      'color.normal': ''
    });
    expect(dataOf(unflattenQuestionTable(rows))).toEqual(SMALL);
  });

  it('refuses a choice-label column of an unknown language code with invalid_locale', () => {
    expect(issuesOf(unflattenQuestionTable(withColumns({ 'choices.a.label.xx': '' })))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'choices.a.label.xx' })
    );
  });

  it('refuses a dotted column naming an unsafe key with invalid_value', () => {
    expect(issuesOf(unflattenQuestionTable(withColumns({ 'custom_data.__proto__.x': '1' })))).toContainEqual(
      expect.objectContaining({ code: 'invalid_value', column: 'custom_data.__proto__.x' })
    );
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('carries the dotted column of a parse issue of a folded value', () => {
    const rows = withColumns({ 'choices.a.normalizableValue': 'x' });
    expect(issuesOf(unflattenQuestionTable(rows))).toContainEqual(
      expect.objectContaining({ code: 'invalid_number', row: 2, column: 'choices.a.normalizableValue' })
    );
    const color = withColumns({ 'color.normal': '5' });
    expect(issuesOf(unflattenQuestionTable(color))).toContainEqual(
      expect.objectContaining({ code: 'invalid_type', row: 2, column: 'color.normal' })
    );
  });
});

describe('readTableRows', () => {
  const read = readCsv(fixtureBytes('dottedColumns.csv'));
  if (!read.success) throw new Error(read.code);

  it('reads the dotted-columns fixture as a document', () => {
    const data = dataOf(unflattenQuestionTable(read.rows, { locales: ['en', 'fi'] }));
    expect(data.questions[0].choices).toEqual([
      { id: '1', label: { en: 'Agree' }, normalizableValue: 1 },
      { id: '2', label: { en: 'Disagree', fi: 'Eri mieltä' }, normalizableValue: 2 }
    ]);
    expect(data.questions[1].custom_data).toEqual({
      infoSections: { en: [{ title: 'Background', content: 'Some background.' }] }
    });
  });

  it('reads each row with its columns, its dotted values unfolded and its present-but-empty cells', () => {
    const result = readTableRows(QUESTION_FORMAT, read.rows, {
      mode: 'patch',
      locales: ['en', 'fi'],
      delimiter: read.delimiter
    });
    const [category, likert, text] = readsOf(result);
    expect(result.success && result.version).toBe(1);
    expect(result.success && result.notices).toEqual([]);
    expect(category).toMatchObject({ kind: 'category', row: 1, paths: [] });
    expect(category.empty).toEqual(['info.en', 'info.fi', 'custom_data', 'custom_data.infoSections', 'color']);
    expect(likert.kind).toBe('question');
    expect(likert.row).toBe(2);
    expect(likert.item.choices).toEqual([
      { id: '1', normalizableValue: 1 },
      { id: '2', normalizableValue: 2 }
    ]);
    expect(likert.paths).toEqual([
      {
        root: 'choices',
        choiceId: '1',
        key: 'label',
        locale: 'en',
        path: ['1', 'label', 'en'],
        value: 'Agree',
        column: 'choices.1.label.en'
      },
      {
        root: 'choices',
        choiceId: '2',
        key: 'label',
        locale: 'en',
        path: ['2', 'label', 'en'],
        value: 'Disagree',
        column: 'choices.2.label.en'
      },
      {
        root: 'choices',
        choiceId: '2',
        key: 'label',
        locale: 'fi',
        path: ['2', 'label', 'fi'],
        value: 'Eri mieltä',
        column: 'choices.2.label.fi'
      }
    ]);
    expect(likert.empty).toEqual([
      'info.en',
      'info.fi',
      'choices.1.label.fi',
      'custom_data',
      'custom_data.infoSections',
      'settings',
      'color'
    ]);
    expect(likert.columns).toMatchObject({ external_id: 'external_id', 'name.en': 'name.en', choices: 'choices' });
    expect(text.paths).toEqual([
      {
        root: 'custom_data',
        path: ['infoSections'],
        value: { en: [{ title: 'Background', content: 'Some background.' }] },
        column: 'custom_data.infoSections'
      }
    ]);
    expect(text.empty).toEqual(['info.en', 'info.fi', 'choices', 'custom_data', 'settings', 'color']);
    expect(text.item.custom_data).toBeUndefined();
  });

  it('lists an empty info.fi beside a filled info.en and keeps it out of the item', () => {
    const rows = flattenTable(QUESTION_FORMAT, SMALL).map((row) => [...row]);
    rows[1][rows[0].indexOf('info.en')] = 'Info';
    const [category] = readsOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch' }));
    expect(category.item.info).toEqual({ en: 'Info' });
    expect(category.empty).toContain('info.fi');
    expect(category.empty).not.toContain('info.en');
    expect(category.empty).not.toContain('external_id');
  });

  it('reads the clear token in a choice-label cell and refuses it in other dotted cells with clear_not_allowed', () => {
    const rows = flattenTable(QUESTION_FORMAT, SMALL, { locales: ['en', 'fi'], expansion: 'all' }).map((row) => [
      ...row
    ]);
    rows[2][rows[0].indexOf('choices.a.label.en')] = '#CLEAR';
    const [, question] = readsOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch' }));
    expect(question.paths).toContainEqual(
      expect.objectContaining({ column: 'choices.a.label.en', value: INTERCHANGE_CLEAR_TOKEN })
    );
    for (const column of ['custom_data.a', 'settings.min', 'color.normal', 'choices.a.normalizableValue']) {
      const withToken = rows.map((row, index) => [...row, index === 0 ? column : index === 2 ? '#CLEAR' : '']);
      expect(readIssuesOf(readTableRows(QUESTION_FORMAT, withToken, { mode: 'patch' }))).toContainEqual(
        expect.objectContaining({ code: 'clear_not_allowed', row: 2, column })
      );
    }
  });

  it('answers the issues of the rows beside the row reads under rowIssues report, and refuses on a header issue', () => {
    const rows = withCell(2, 'sort_order', 'x');
    const result = readTableRows(QUESTION_FORMAT, rows, { mode: 'patch', rowIssues: 'report' });
    expect(readsOf(result).map(({ row }) => row)).toEqual([1, 2]);
    expect(result.success && result.issues).toEqual([
      { code: 'invalid_number', path: [], row: 2, column: 'sort_order' }
    ]);
    expect(readIssuesOf(readTableRows(QUESTION_FORMAT, rows, { mode: 'patch' }))).toEqual([
      { code: 'invalid_number', path: [], row: 2, column: 'sort_order' }
    ]);
    const unknown = rows.map((row, index) => [...row, index === 0 ? 'bogus' : '']);
    expect(readIssuesOf(readTableRows(QUESTION_FORMAT, unknown, { mode: 'patch', rowIssues: 'report' }))).toEqual([
      { code: 'unknown_column', path: [], column: 'bogus' }
    ]);
  });

  it('answers empty arrays in document mode', () => {
    const reads = readsOf(readTableRows(QUESTION_FORMAT, read.rows, { mode: 'document', locales: ['en', 'fi'] }));
    expect(reads.every(({ empty }) => empty.length === 0)).toBe(true);
  });
});
