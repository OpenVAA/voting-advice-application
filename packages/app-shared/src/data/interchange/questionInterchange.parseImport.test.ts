/**
 * `parseImportJson` and `parseImportTable`: an import file read as a patch, with the source of every item, the issues of its items beside the accepted ones, the issues of the document refusing it outright, and a result the posted-patch schema accepts unchanged.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INTERCHANGE_CLEAR_TOKEN } from './core/clear';
import { parseImportJson, parseImportTable } from './core/parseImport';
import { flattenTable } from './core/table';
import { QUESTION_FORMAT } from './questionInterchange.schema';
import { readCsv } from '../../utils/csv';
import type { InterchangeIssue } from './core/errors';
import type { ImportParseResult } from './core/parseImport';
import type { QuestionImportPatch } from './questionInterchange';

const UUID = '0b6f1c1e-6a3d-4a8e-9c1e-2f4b5d6e7f80';
const LOCALES = ['en', 'fi', 'sv'];

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as Record<string, unknown> & {
  question_categories: Array<Record<string, unknown>>;
  questions: Array<Record<string, unknown>>;
};

/** The patch of a parse that must succeed, checked against the posted-patch schema. */
function patchOf(result: ImportParseResult<QuestionImportPatch>): QuestionImportPatch {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  expect(QUESTION_FORMAT.importSchema.parse(result.patch)).toEqual(result.patch);
  return result.patch;
}

/** The row-level issues of a parse that must succeed. */
function rowIssuesOf(result: ImportParseResult<QuestionImportPatch>): Array<InterchangeIssue> {
  if (!result.success) throw new Error(`Expected success, got ${JSON.stringify(result.issues)}`);
  return result.issues;
}

/** The issues of a parse that must refuse the file. */
function refusalOf(result: ImportParseResult<QuestionImportPatch>): Array<InterchangeIssue> {
  if (result.success) throw new Error('Expected the file to be refused');
  return result.issues;
}

/** A JSON import of the given collections. */
function json(body: Record<string, unknown>): Record<string, unknown> {
  return { format: 'openvaa-questions', version: 1, ...body };
}

/** The rows of a CSV text. */
function csv(text: string): { rows: Array<Array<string>>; delimiter: ',' | ';' | '\t' } {
  const read = readCsv(new TextEncoder().encode(text));
  if (!read.success) throw new Error(read.code);
  return { rows: read.rows, delimiter: read.delimiter };
}

/** The rows and delimiter of a fixture file. */
function fixtureCsv(name: string): { rows: Array<Array<string>>; delimiter: ',' | ';' | '\t' } {
  const read = readCsv(new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url))));
  if (!read.success) throw new Error(read.code);
  return { rows: read.rows, delimiter: read.delimiter };
}

describe('parseImportJson', () => {
  it('reads an export document into one item per category and question, in file order', () => {
    const patch = patchOf(parseImportJson(QUESTION_FORMAT, fixture));
    expect(patch.format_version).toBe(1);
    expect(patch.question_categories.map(({ item }) => item.external_id)).toEqual(
      fixture.question_categories.map(({ external_id }) => external_id)
    );
    expect(patch.questions.map(({ item }) => item)).toEqual(fixture.questions);
    expect(patch.questions.map(({ source }) => source.position)).toEqual(fixture.questions.map((_, i) => i));
    expect(patch.questions[0].source).toEqual({ position: 0, columns: {}, empty: [] });
    expect(patch.notices).toEqual([]);
  });

  it('answers no issues for an export document', () => {
    expect(rowIssuesOf(parseImportJson(QUESTION_FORMAT, fixture))).toEqual([]);
  });

  it('reads a partial file and takes a missing collection as empty', () => {
    const patch = patchOf(
      parseImportJson(QUESTION_FORMAT, json({ questions: [{ external_id: 'q1', name: { sv: 'x' } }] }))
    );
    expect(patch.question_categories).toEqual([]);
    expect(patch.questions).toEqual([
      { item: { external_id: 'q1', name: { sv: 'x' } }, source: { position: 0, columns: {}, empty: [] }, paths: [] }
    ]);
  });

  it('moves empty-string locale values to source.empty', () => {
    const patch = patchOf(
      parseImportJson(
        QUESTION_FORMAT,
        json({
          questions: [
            {
              external_id: 'q1',
              name: { en: 'x', fi: '' },
              info: { sv: '' },
              choices: [
                { id: '1', label: { en: 'A', fi: '' } },
                { id: 'b', label: { fi: '' } }
              ]
            }
          ]
        })
      )
    );
    const [{ item, source }] = patch.questions;
    expect(item).toEqual({
      external_id: 'q1',
      name: { en: 'x' },
      choices: [{ id: '1', label: { en: 'A' } }, { id: 'b' }]
    });
    expect(source.empty).toEqual(['name.fi', 'info.sv', 'choices.1.label.fi', 'choices.b.label.fi']);
  });

  it('reads the clear token where it clears', () => {
    const patch = patchOf(
      parseImportJson(
        QUESTION_FORMAT,
        json({ questions: [{ external_id: 'q1', info: { sv: '#CLEAR' }, color: '#CLEAR' }] })
      )
    );
    expect(patch.questions[0].item).toEqual({ external_id: 'q1', info: { sv: '#CLEAR' }, color: '#CLEAR' });
  });

  describe('envelope', () => {
    it.each([null, [], 'x', 1])('refuses %j with not_an_object only', (input) => {
      expect(refusalOf(parseImportJson(QUESTION_FORMAT, input))).toEqual([{ code: 'not_an_object', path: [] }]);
    });

    it('refuses another format with unsupported_format only', () => {
      expect(refusalOf(parseImportJson(QUESTION_FORMAT, { format: 'x', version: 1, questions: 'bad' }))).toEqual([
        { code: 'unsupported_format', path: ['format'] }
      ]);
    });

    it('refuses a missing version with missing_version only', () => {
      expect(refusalOf(parseImportJson(QUESTION_FORMAT, { format: 'openvaa-questions', questions: 'bad' }))).toEqual([
        { code: 'missing_version', path: ['version'] }
      ]);
    });

    it('refuses another version with unsupported_version only', () => {
      expect(refusalOf(parseImportJson(QUESTION_FORMAT, json({ version: 2, questions: 'bad' })))).toEqual([
        { code: 'unsupported_version', path: ['version'], params: { version: '2' } }
      ]);
    });

    it('refuses an unknown top-level key and a collection that is not a list', () => {
      expect(refusalOf(parseImportJson(QUESTION_FORMAT, json({ project_id: UUID, questions: {} })))).toEqual([
        { code: 'forbidden_key', path: ['project_id'], params: { key: 'project_id' } },
        { code: 'invalid_type', path: ['questions'], params: { expected: 'array' } }
      ]);
    });
  });

  describe('item issues', () => {
    const input = json({
      question_categories: [{ external_id: 'c1', name: '#CLEAR' }, { external_id: 'c2' }],
      questions: [
        { external_id: 'q1', category: UUID },
        { external_id: 'q2', name: { en: 'x' } },
        { external_id: 'q2', name: { en: 'y' } },
        { external_id: 'q3', elections: ['e1', 'e1'] },
        { external_id: 'q4', project_id: 'p' },
        { external_id: 'q5', name: { xx: 'x' } }
      ]
    });

    it('come back beside the accepted items, with their JSON paths', () => {
      expect(rowIssuesOf(parseImportJson(QUESTION_FORMAT, input))).toEqual([
        { code: 'clear_required', path: ['question_categories', 0, 'name'] },
        { code: 'uuid_reference', path: ['questions', 0, 'category'] },
        { code: 'forbidden_key', path: ['questions', 4, 'project_id'], params: { key: 'project_id' } },
        { code: 'invalid_locale', path: ['questions', 5, 'name', 'xx'], params: { locale: 'xx' } },
        { code: 'duplicate_external_id', path: ['questions', 2, 'external_id'], params: { external_id: 'q2' } },
        { code: 'duplicate_reference', path: ['questions', 3, 'elections', 1], params: { external_id: 'e1' } }
      ]);
    });

    it('leave their items out of the patch', () => {
      const patch = patchOf(parseImportJson(QUESTION_FORMAT, input));
      expect(patch.question_categories.map(({ item, source }) => [item.external_id, source.position])).toEqual([
        ['c2', 1]
      ]);
      expect(patch.questions.map(({ item, source }) => [item.external_id, source.position])).toEqual([['q2', 1]]);
    });
  });

  it('drops the values of a supported but unserved locale with one unservedLocales notice', () => {
    const patch = patchOf(
      parseImportJson(
        QUESTION_FORMAT,
        json({
          questions: [
            { external_id: 'q1', name: { en: 'x', sv: 'y' }, info: { sv: 'z' } },
            { external_id: 'q2', choices: [{ id: '1', label: { sv: 'a', fi: 'b' } }] }
          ]
        }),
        { locales: ['en', 'fi'] }
      )
    );
    expect(patch.questions.map(({ item }) => item)).toEqual([
      { external_id: 'q1', name: { en: 'x' } },
      { external_id: 'q2', choices: [{ id: '1', label: { fi: 'b' } }] }
    ]);
    expect(patch.notices).toEqual([{ code: 'unservedLocales', params: { languages: ['sv'] } }]);
  });

  it('drops an unserved locale from the localized records of custom_data and lists it in the notice', () => {
    const patch = patchOf(
      parseImportJson(
        QUESTION_FORMAT,
        json({
          questions: [
            {
              external_id: 'q1',
              custom_data: { infoSections: { en: [{ title: 'T' }], sv: [] }, terms: { sv: [] }, arguments: { en: [] } }
            }
          ]
        }),
        { locales: ['en', 'fi'] }
      )
    );
    expect(patch.questions.map(({ item }) => item)).toEqual([
      { external_id: 'q1', custom_data: { infoSections: { en: [{ title: 'T' }] }, arguments: { en: [] } } }
    ]);
    expect(patch.notices).toEqual([{ code: 'unservedLocales', params: { languages: ['sv'] } }]);
  });

  it('drops the unserved locales of the range labels, leaving out a label without any other and keeping plain text', () => {
    const patch = patchOf(
      parseImportJson(
        QUESTION_FORMAT,
        json({
          questions: [
            {
              external_id: 'q1',
              custom_data: { rangeLabels: { top: { en: 'T', sv: 'T sv' }, bottom: { sv: 'B sv' } } }
            },
            { external_id: 'q2', custom_data: { min: 1, rangeLabels: { top: { sv: 'T sv' } } } },
            { external_id: 'q3', custom_data: { rangeLabels: { top: 'Plain' } } }
          ]
        }),
        { locales: ['en', 'fi'] }
      )
    );
    expect(patch.questions.map(({ item }) => item.custom_data)).toEqual([
      { rangeLabels: { top: { en: 'T' } } },
      { min: 1 },
      { rangeLabels: { top: 'Plain' } }
    ]);
    expect(patch.notices).toEqual([{ code: 'unservedLocales', params: { languages: ['sv'] } }]);
  });

  it('refuses an unknown locale in a range label with invalid_locale at its path', () => {
    expect(
      rowIssuesOf(
        parseImportJson(
          QUESTION_FORMAT,
          json({ questions: [{ external_id: 'q1', custom_data: { rangeLabels: { bottom: { fl: 'B' } } } }] })
        )
      )
    ).toEqual([
      {
        code: 'invalid_locale',
        path: ['questions', 0, 'custom_data', 'rangeLabels', 'bottom', 'fl'],
        params: { locale: 'fl' }
      }
    ]);
  });

  it('refuses an unknown locale in the filling info with invalid_locale at its path', () => {
    expect(
      rowIssuesOf(
        parseImportJson(
          QUESTION_FORMAT,
          json({ questions: [{ external_id: 'q1', custom_data: { fillingInfo: { fl: 'Max 100.' } } }] })
        )
      )
    ).toEqual([
      { code: 'invalid_locale', path: ['questions', 0, 'custom_data', 'fillingInfo', 'fl'], params: { locale: 'fl' } }
    ]);
  });

  it('refuses an unknown locale in the localized records of custom_data with invalid_locale', () => {
    expect(
      rowIssuesOf(
        parseImportJson(
          QUESTION_FORMAT,
          json({ questions: [{ external_id: 'q1', custom_data: { terms: { fl: [] } } }] })
        )
      )
    ).toEqual([
      { code: 'invalid_locale', path: ['questions', 0, 'custom_data', 'terms', 'fl'], params: { locale: 'fl' } }
    ]);
  });

  it('notes an external id in scientific notation', () => {
    const patch = patchOf(parseImportJson(QUESTION_FORMAT, json({ questions: [{ external_id: '1.23E+15' }] })));
    expect(patch.notices).toEqual([
      { code: 'scientificId', column: 'external_id', params: { external_id: '1.23E+15' } }
    ]);
  });

  it('refuses a __proto__ key with invalid_value and pollutes nothing', () => {
    const input = JSON.parse(
      '{"format":"openvaa-questions","version":1,"questions":[{"external_id":"q1","custom_data":{"__proto__":{"polluted":true}}}]}'
    ) as unknown;
    expect(rowIssuesOf(parseImportJson(QUESTION_FORMAT, input))).toEqual([
      { code: 'invalid_value', path: ['questions', 0, 'custom_data', '__proto__'] }
    ]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('parseImportTable', () => {
  it('reads a table of external ids and one locale into a patch of that locale', () => {
    const { rows } = csv('format_version,kind,external_id,name.sv\r\n1,question,q1,Fråga\r\n');
    const patch = patchOf(parseImportTable(QUESTION_FORMAT, rows, { locales: LOCALES }));
    expect(patch.questions).toEqual([
      {
        item: { external_id: 'q1', name: { sv: 'Fråga' } },
        source: { row: 1, position: 0, columns: { external_id: 'external_id', 'name.sv': 'name.sv' }, empty: [] },
        paths: []
      }
    ]);
    expect(patch.question_categories).toEqual([]);
  });

  it('lists an empty cell of a present column in source.empty and reads the clear token', () => {
    const { rows } = csv('format_version,kind,external_id,info.fi,info.sv\r\n1,question,q1,,#CLEAR\r\n');
    const [{ item, source }] = patchOf(parseImportTable(QUESTION_FORMAT, rows, { locales: LOCALES })).questions;
    expect(item).toEqual({ external_id: 'q1', info: { sv: INTERCHANGE_CLEAR_TOKEN } });
    expect(source.empty).toEqual(['info.fi']);
  });

  it('carries the dotted values of a row and its empty dotted cells', () => {
    const { rows, delimiter } = fixtureCsv('dottedColumns.csv');
    const patch = patchOf(parseImportTable(QUESTION_FORMAT, rows, { locales: ['en', 'fi'], delimiter }));
    const [likert, text] = patch.questions;
    expect(likert.paths.map(({ column }) => column)).toEqual([
      'choices.1.label.en',
      'choices.2.label.en',
      'choices.2.label.fi'
    ]);
    expect(likert.source.empty).toContain('choices.1.label.fi');
    expect(text.paths).toEqual([
      {
        root: 'custom_data',
        path: ['infoSections'],
        value: { en: [{ title: 'Background', content: 'Some background.' }] },
        column: 'custom_data.infoSections'
      }
    ]);
    expect(patch.question_categories[0].source).toMatchObject({ row: 1, position: 0 });
    expect(text.source).toMatchObject({ row: 3, position: 1 });
  });

  it('carries the decimalComma notice of the Nordic Excel fixture', () => {
    const { rows, delimiter } = fixtureCsv('nordicExcel.csv');
    const patch = patchOf(parseImportTable(QUESTION_FORMAT, rows, { locales: ['en', 'fi'], delimiter }));
    expect(patch.questions[0].item.sort_order).toBe(2.5);
    expect(patch.notices).toEqual([
      { code: 'decimalComma', row: 2, column: 'sort_order', params: { value: '2,5', number: 2.5 } }
    ]);
  });

  describe('the spreadsheet pitfalls fixture', () => {
    const { rows, delimiter } = fixtureCsv('spreadsheetPitfalls.csv');

    it('notes the scientific-notation id and refuses the near-miss token on its row', () => {
      const result = parseImportTable(QUESTION_FORMAT, rows, { locales: ['en', 'fi'], delimiter });
      expect(rowIssuesOf(result)).toEqual([
        {
          code: 'near_clear_token',
          path: [],
          row: 2,
          column: 'info.en',
          params: { token: INTERCHANGE_CLEAR_TOKEN }
        }
      ]);
      const patch = patchOf(result);
      expect(patch.question_categories.map(({ item }) => item.external_id)).toEqual(['007']);
      expect(patch.questions).toEqual([]);
      expect(patch.notices).toEqual([
        { code: 'scientificId', row: 2, column: 'external_id', params: { external_id: '1.23E+15' } }
      ]);
    });

    it('keeps the formula text as text once the near miss is gone', () => {
      const fixed = rows.map((row) => [...row]);
      fixed[2][fixed[0].indexOf('info.en')] = '';
      const patch = patchOf(parseImportTable(QUESTION_FORMAT, fixed, { locales: ['en', 'fi'], delimiter }));
      expect(patch.questions[0].item).toMatchObject({ external_id: '1.23E+15', name: { en: '=1+1', fi: 'Kaava' } });
    });
  });

  describe('row issues', () => {
    const { rows } = csv(
      [
        'format_version,kind,external_id,category,sort_order,name,name.en',
        '1,question,q1,c1,1,,One',
        '1,question,q1,c1,2,,Again',
        '1,question,q2,c1,x,,Two',
        '1,question,q3,c1,3,#CLEAR,',
        `1,question,q4,${UUID},4,,Four`,
        '1,category,c1,,5,,Category'
      ].join('\r\n') + '\r\n'
    );
    const result = parseImportTable(QUESTION_FORMAT, rows, { locales: LOCALES });

    it('come back with their row and column while the file is accepted', () => {
      expect(rowIssuesOf(result)).toEqual([
        { code: 'invalid_number', path: [], row: 3, column: 'sort_order' },
        { code: 'clear_required', path: ['questions', 3, 'name'], row: 4, column: 'name' },
        { code: 'uuid_reference', path: ['questions', 4, 'category'], row: 5, column: 'category' },
        {
          code: 'duplicate_external_id',
          path: ['questions', 1, 'external_id'],
          row: 2,
          column: 'external_id',
          params: { external_id: 'q1' }
        }
      ]);
    });

    it('leave their rows out of the patch and keep the others', () => {
      const patch = patchOf(result);
      expect(patch.questions.map(({ item, source }) => [item.external_id, source.row, source.position])).toEqual([
        ['q1', 1, 0]
      ]);
      expect(
        patch.question_categories.map(({ item, source }) => [item.external_id, source.row, source.position])
      ).toEqual([['c1', 6, 0]]);
    });
  });

  describe('document issues refuse the file', () => {
    it.each([
      ['missing_column', 'format_version,external_id,name.en\r\n1,q1,x\r\n'],
      ['duplicate_column', 'format_version,kind,external_id,name.en,name.en\r\n1,question,q1,x,y\r\n'],
      ['unknown_column', 'format_version,kind,external_id,bogus\r\n1,question,q1,x\r\n'],
      ['mixed_versions', 'format_version,kind,external_id\r\n1,question,q1\r\n2,question,q2\r\n'],
      ['missing_version', 'format_version,kind,external_id\r\n,question,q1\r\n']
    ])('%s', (code, text) => {
      expect(refusalOf(parseImportTable(QUESTION_FORMAT, csv(text).rows, { locales: LOCALES }))).toContainEqual(
        expect.objectContaining({ code })
      );
    });

    it('refuses an unsupported version', () => {
      expect(
        refusalOf(parseImportTable(QUESTION_FORMAT, csv('format_version,kind,external_id\r\n2,question,q1\r\n').rows))
      ).toEqual([
        { code: 'unsupported_version', path: ['version'], column: 'format_version', params: { version: '2' } }
      ]);
    });
  });

  it('reads every expansion of the export fixture into a patch the posted-patch schema accepts', () => {
    for (const expansion of ['default', 'all', 'none'] as const) {
      const rows = flattenTable(QUESTION_FORMAT, fixture as never, { expansion });
      const result = parseImportTable(QUESTION_FORMAT, rows);
      expect(rowIssuesOf(result)).toEqual([]);
      const patch = patchOf(result);
      expect(patch.question_categories).toHaveLength(fixture.question_categories.length);
      expect(patch.questions).toHaveLength(fixture.questions.length);
    }
  });
});
