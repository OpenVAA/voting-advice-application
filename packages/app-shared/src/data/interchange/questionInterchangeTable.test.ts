/**
 * The table form of the question interchange format: flatten to one row per item and back, through CSV bytes, for every question type and category type, and the coded refusals of a malformed table with the row and column that caused them.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseQuestionInterchange } from './parseQuestionInterchange';
import { QUESTION_INTERCHANGE_CLEAR_TOKEN } from './questionInterchangeClear';
import { flattenQuestionTable, QUESTION_TABLE_FIXED_COLUMNS, unflattenQuestionTable } from './questionInterchangeTable';
import { readCsv, writeCsv } from '../../utils/csv';
import type { QuestionInterchangeParseResult } from './parseQuestionInterchange';
import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';
import type { QuestionTableNotice, QuestionTableParseResult } from './questionInterchangeTable';

const fixtureInput = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as unknown;

/** The data of a parse that must succeed. */
function dataOf(result: QuestionInterchangeParseResult): QuestionInterchange {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.data;
}

/** The notices of a table read that must succeed. */
function noticesOf(result: QuestionTableParseResult): Array<QuestionTableNotice> {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.notices;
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
  it('Default layout: writes the fixed columns in order around one column per localized field and locale, choice labels after choices, categories first', () => {
    const rows = flattenQuestionTable(fixture);
    const header = rows[0];
    expect(header.slice(0, 8)).toEqual(QUESTION_TABLE_FIXED_COLUMNS.slice(0, 8));
    expect(header.slice(8, 14)).toEqual(['name.en', 'name.fi', 'short_name.en', 'short_name.fi', 'info.en', 'info.fi']);
    expect(header.slice(14).filter((column) => !column.startsWith('choices.'))).toEqual(
      QUESTION_TABLE_FIXED_COLUMNS.slice(8)
    );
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
    const rows = flattenQuestionTable(fixture, { locales: ['fi', 'en', 'sv'] });
    const header = rows[0];
    expect(header.filter((column) => column.startsWith('name.'))).toEqual(['name.fi', 'name.en', 'name.sv']);
    const sv = header.indexOf('name.sv');
    expect(rows.slice(1).every((row) => row[sv] === '')).toBe(true);
  });
});

describe('the Columns setting', () => {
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
    const rows = flattenQuestionTable(LIKERT, { locales: ['en', 'fi'] });
    expect(cellOf(rows, 2, 'choices')).toBe('[{"id":"1","normalizableValue":1}]');
    expect(cellOf(rows, 2, 'choices.1.label.en')).toBe('Agree');
    expect(cellOf(rows, 2, 'choices.1.label.fi')).toBe('');
    expect(rows[0]).toContain('name.fi');
    expect(rows[0].some((column) => /^(custom_data|settings|color)\./.test(column))).toBe(false);
    expect(rows[0]).not.toContain('choices.1.normalizableValue');
  });

  it('None writes each localized field and choices as one JSON cell, and no localized or dotted column', () => {
    const rows = flattenQuestionTable(LIKERT, { locales: ['en', 'fi'], expansion: 'none' });
    expect(rows[0].filter((column) => column.includes('.'))).toEqual([]);
    expect(rows[0].slice(8, 11)).toEqual(['name', 'short_name', 'info']);
    expect(cellOf(rows, 2, 'name')).toBe('{"en":"Q"}');
    expect(cellOf(rows, 2, 'short_name')).toBe('');
    expect(cellOf(rows, 2, 'choices')).toBe('[{"id":"1","label":{"en":"Agree"},"normalizableValue":1}]');
  });

  it('All expands custom_data, settings, color and every choice key into dotted columns holding JSON values', () => {
    const rows = flattenQuestionTable(LIKERT, { locales: ['en', 'fi'], expansion: 'all' });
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
              { id: 1, label: { en: 'Number' } },
              { id: '1', label: { en: 'Text' } }
            ]
          }
        ]
      );
      const rows = flattenQuestionTable(colliding, { locales: ['en'], expansion });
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
    const rows = flattenQuestionTable(two, { locales: ['en'], expansion: 'all' });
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
    const rows = flattenQuestionTable(FORMULAS);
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
    const rows = rowsOf(writeCsv(flattenQuestionTable(FORMULAS)));
    expect(dataOf(unflattenQuestionTable(rows, { mode: 'patch' }))).toEqual(FORMULAS);
  });

  it('exports a stored text equal to the clear token escaped and reads it back as text in both modes', () => {
    const stored = doc([{ ...SMALL.question_categories[0], info: { en: QUESTION_INTERCHANGE_CLEAR_TOKEN } }]);
    const rows = flattenQuestionTable(stored);
    expect(rows[1][rows[0].indexOf('info.en')]).toBe("'#CLEAR");
    expect(dataOf(unflattenQuestionTable(rows))).toEqual(stored);
    expect(dataOf(unflattenQuestionTable(rows, { mode: 'patch' }))).toEqual(stored);
  });
});

describe('the clear token in a cell', () => {
  /** The small table in three locales with one cell of a data row replaced. */
  function withSvCell(row: number, column: string, value: string): Array<Array<string>> {
    const rows = flattenQuestionTable(SMALL, { locales: ['en', 'fi', 'sv'] }).map((r) => [...r]);
    rows[row][rows[0].indexOf(column)] = value;
    return rows;
  }

  it('reads the token as the value of its key in patch mode', () => {
    const read = dataOf(unflattenQuestionTable(withSvCell(1, 'info.sv', '#CLEAR'), { mode: 'patch' }));
    expect(read.question_categories[0].info).toEqual({ sv: QUESTION_INTERCHANGE_CLEAR_TOKEN });
  });

  it('reads the token in a JSON column before parsing the cell as JSON in patch mode', () => {
    // The whole-document schema still wants an object here; the token reaches it instead of an invalid_json_cell.
    expect(issuesOf(unflattenQuestionTable(withSvCell(1, 'color', '#CLEAR'), { mode: 'patch' }))).toEqual([
      {
        code: 'invalid_type',
        path: ['question_categories', 0, 'color'],
        row: 1,
        column: 'color',
        params: { expected: 'object' }
      }
    ]);
  });

  it.each(['#clear', ' #CLEAR', '#CLEAR '])('refuses the near miss %j with near_clear_token in patch mode', (cell) => {
    expect(issuesOf(unflattenQuestionTable(withSvCell(1, 'info.sv', cell), { mode: 'patch' }))).toContainEqual({
      code: 'near_clear_token',
      path: [],
      row: 1,
      column: 'info.sv',
      params: { token: QUESTION_INTERCHANGE_CLEAR_TOKEN }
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
    const result = unflattenQuestionTable(read.rows, {
      mode: 'patch',
      delimiter: read.delimiter,
      locales: ['en', 'fi']
    });
    const data = dataOf(result);
    expect(data.questions.map(({ sort_order }) => sort_order)).toEqual([2.5, 3]);
    expect(data.questions[0].choices).toHaveLength(2);
    expect(data.questions[1].info).toEqual({ fi: 'Ensimmäinen rivi;\nToinen rivi.' });
    expect(noticesOf(result)).toEqual([
      { code: 'decimalComma', row: 2, column: 'sort_order', params: { value: '2,5', number: 2.5 } }
    ]);
  });

  it('splits an unquoted decimal comma in a comma file into two cells, ragged_row', () => {
    const text =
      'format_version,kind,external_id,category_type,sort_order,name.en\r\n1,category,c1,opinion,2,5,One\r\n';
    const read = readCsv(new TextEncoder().encode(text));
    if (!read.success) throw new Error(read.code);
    expect(issuesOf(unflattenQuestionTable(read.rows, { mode: 'patch', delimiter: read.delimiter }))).toContainEqual(
      expect.objectContaining({ code: 'ragged_row', row: 1 })
    );
  });

  it('refuses a decimal comma in a number cell unless the file is semicolon-delimited', () => {
    expect(issuesOf(unflattenQuestionTable(withCell(1, 'sort_order', '2,5'), { delimiter: ',' }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_number', row: 1, column: 'sort_order' })
    );
  });

  it('refuses a date-like sort order 2.5.2026 with invalid_number in a semicolon file', () => {
    expect(
      issuesOf(unflattenQuestionTable(withCell(1, 'sort_order', '2.5.2026'), { mode: 'patch', delimiter: ';' }))
    ).toContainEqual(expect.objectContaining({ code: 'invalid_number', row: 1, column: 'sort_order' }));
  });
});

describe('unserved locales', () => {
  const rows = flattenQuestionTable(SMALL, { locales: ['en', 'fi', 'sv'] }).map((r) => [...r]);
  rows[1][rows[0].indexOf('name.sv')] = 'Ett';
  rows[1][rows[0].indexOf('info.sv')] = 'Info';

  it('drops the cells of a known but unserved locale in patch mode, with one file-level notice', () => {
    const result = unflattenQuestionTable(rows, { mode: 'patch', locales: ['en', 'fi'] });
    expect(dataOf(result)).toEqual(SMALL);
    expect(noticesOf(result)).toEqual([{ code: 'unservedLocales', params: { languages: ['sv'] } }]);
  });

  it('keeps refusing it with invalid_locale in document mode', () => {
    expect(issuesOf(unflattenQuestionTable(rows, { locales: ['en', 'fi'] }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'name.sv' })
    );
  });

  it('refuses a language code no locale knows with invalid_locale in patch mode too', () => {
    const unknown = flattenQuestionTable(SMALL).map((row, i) => [...row, i === 0 ? 'name.xx' : 'X']);
    expect(issuesOf(unflattenQuestionTable(unknown, { mode: 'patch' }))).toContainEqual(
      expect.objectContaining({ code: 'invalid_locale', column: 'name.xx' })
    );
  });

  it('answers no notices in document mode', () => {
    expect(noticesOf(unflattenQuestionTable(flattenQuestionTable(SMALL)))).toEqual([]);
  });
});

describe('the spreadsheet pitfalls fixture', () => {
  const read = readCsv(fixtureBytes('spreadsheetPitfalls.csv'));
  if (!read.success) throw new Error(read.code);

  it('refuses its near-miss token cell with near_clear_token in patch mode', () => {
    expect(issuesOf(unflattenQuestionTable(read.rows, { mode: 'patch', delimiter: read.delimiter }))).toEqual([
      {
        code: 'near_clear_token',
        path: [],
        row: 2,
        column: 'info.en',
        params: { token: QUESTION_INTERCHANGE_CLEAR_TOKEN }
      }
    ]);
  });

  it('keeps its ids and its unescaped formula as text once the near miss is gone', () => {
    const rows = read.rows.map((row) => [...row]);
    rows[2][rows[0].indexOf('info.en')] = '';
    const data = dataOf(unflattenQuestionTable(rows, { mode: 'patch', delimiter: read.delimiter }));
    expect(data.question_categories[0].external_id).toBe('007');
    expect(data.questions[0].external_id).toBe('1.23E+15');
    expect(data.questions[0].name).toEqual({ en: '=1+1', fi: 'Kaava' });
  });
});
