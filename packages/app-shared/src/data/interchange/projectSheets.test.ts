/**
 * The workbook form of a project: which sheets and columns it has, and that its sheets read back as the rows they hold, with the place of each problem.
 */

import { describe, expect, it } from 'vitest';
import { parseImportSheets } from './core/sheets';
import { decodeTextList, encodeTextList } from './core/table';
import { PROJECT_FORMAT } from './projectInterchange.schema';
import { projectSheets } from './projectSheets';

const EMPTY = {
  format: 'openvaa-project',
  version: 1,
  elections: [],
  constituency_groups: [],
  constituencies: [],
  question_categories: [],
  questions: [],
  organizations: [],
  candidates: [],
  factions: [],
  alliances: []
};

const LOCALES = ['en', 'fi'];

/** What the wizard makes: one election and one constituency. */
const SET_UP = {
  ...EMPTY,
  elections: [
    {
      external_id: 'election-1',
      name: { en: 'Council' },
      nomination_shape: 'organization_list_and_independents',
      constituency_groups: ['g1', 'g2']
    }
  ],
  constituency_groups: [{ external_id: 'g1', name: { en: 'Area' }, constituencies: ['c1'] }],
  constituencies: [{ external_id: 'c1', name: { en: 'Town' } }]
};

const FILLED = {
  ...SET_UP,
  question_categories: [{ external_id: 'cat', name: { en: 'Taxes' }, category_type: 'opinion', draft: false }],
  questions: [
    {
      external_id: 'q1',
      type: 'singleChoiceOrdinal',
      category: 'cat',
      name: { en: 'Lower?' },
      choices: [
        { id: '1', label: { en: 'No', fi: 'Ei' }, normalizableValue: 1 },
        { id: '2', label: { en: 'Yes', fi: 'Kyllä' }, normalizableValue: 2 }
      ],
      draft: false
    }
  ],
  candidates: [
    {
      external_id: 'a',
      first_name: 'Ann',
      last_name: 'Oak',
      nominations: [{ election: 'election-1', constituency: 'c1', confirmed: true }],
      answers: { q1: { value: '2' } }
    }
  ]
};

function headerOf(sheets: ReturnType<typeof projectSheets>, name: string): Array<string> | undefined {
  return sheets.find((sheet) => sheet.name === name)?.rows[0];
}

describe('projectSheets', () => {
  it('has a sheet per thing to fill, with the common columns and one per language', () => {
    const sheets = projectSheets(SET_UP, { locales: LOCALES });
    expect(sheets.map(({ name }) => name)).toEqual([
      'elections',
      'constituency_groups',
      'constituencies',
      'question_categories',
      'questions',
      'organizations',
      'candidates'
    ]);
    expect(sheets[2].rows).toEqual([
      ['external_id', 'constituency_groups', 'name.en', 'name.fi'],
      ['c1', 'g1', 'Town', '']
    ]);
    expect(headerOf(sheets, 'constituency_groups')).toEqual(['external_id', 'name.en', 'name.fi']);
    expect(headerOf(sheets, 'questions')).toContain('choices.5.label.fi');
    expect(headerOf(sheets, 'questions')).not.toContain('choices');
    expect(headerOf(sheets, 'candidates')).toContain('nominations.1.organization');
    expect(sheets[0].rows[1]).toContain('g1, g2');
  });

  it('leaves out the entities and parents that no election nominates', () => {
    const elections = [{ ...SET_UP.elections[0], nomination_shape: 'candidate_only' }];
    const sheets = projectSheets({ ...SET_UP, elections }, { locales: LOCALES });
    expect(headerOf(sheets, 'organizations')).toBeUndefined();
    expect(headerOf(sheets, 'candidates')).not.toContain('nominations.1.organization');
  });

  it('has every sheet and column when extended', () => {
    const sheets = projectSheets(SET_UP, { locales: LOCALES, extended: true });
    expect(sheets).toHaveLength(9);
    expect(headerOf(sheets, 'constituencies')).toContain('custom_data');
  });

  it('has an answer column for each published question', () => {
    expect(headerOf(projectSheets(FILLED, { locales: LOCALES }), 'candidates')).toContain('answers.q1');
    const drafted = { ...FILLED, candidates: [], questions: [{ ...FILLED.questions[0], draft: true }] };
    expect(headerOf(projectSheets(drafted, { locales: LOCALES }), 'candidates')).not.toContain('answers.q1');
  });

  it('keeps the choices cell of a question whose choices are in another order than the columns', () => {
    const choices = [...FILLED.questions[0].choices].reverse();
    const sheets = projectSheets({ ...FILLED, questions: [{ ...FILLED.questions[0], choices }] }, { locales: LOCALES });
    expect(headerOf(sheets, 'questions')).toContain('choices');
  });
});

describe('parseImportSheets', () => {
  it('reads the workbook of a project back, with the place of each row', () => {
    const read = parseImportSheets(PROJECT_FORMAT, projectSheets(FILLED, { locales: LOCALES }), { locales: LOCALES });
    if (!read.success) throw new Error(JSON.stringify(read.issues));
    expect(read.issues).toEqual([]);
    expect(read.patch.elections[0].item.constituency_groups).toEqual(['g1', 'g2']);
    expect(read.patch.constituency_groups.map(({ item }) => item)).toEqual(FILLED.constituency_groups);
    expect(read.patch.candidates[0].item.nominations).toEqual(FILLED.candidates[0].nominations);
    expect(read.patch.candidates[0].source.place).toEqual({ sheet: 'candidates', row: 2 });
    expect(read.patch.questions[0].paths).toHaveLength(6);
  });

  describe('the groups of a constituency', () => {
    function read(groups: Array<Array<string>>, ...cells: Array<string>) {
      return parseImportSheets(PROJECT_FORMAT, [
        { name: 'constituency_groups', rows: groups },
        {
          name: 'constituencies',
          rows: [['external_id', 'constituency_groups'], ...cells.map((cell, index) => [`c${index + 1}`, cell])]
        }
      ]);
    }
    function groupsOf(result: ReturnType<typeof read>) {
      if (!result.success) throw new Error(JSON.stringify(result.issues));
      expect(result.issues).toEqual([]);
      return result.patch.constituency_groups;
    }

    it('are one or several, and a group that no row names has an empty list', () => {
      const groups = groupsOf(read([['external_id'], ['g1'], ['g2'], ['g3']], 'g1', 'g1, g2', ''));
      expect(groups.map(({ item }) => item)).toEqual([
        { external_id: 'g1', constituencies: ['c1', 'c2'] },
        { external_id: 'g2', constituencies: ['c2'] },
        { external_id: 'g3', constituencies: [] }
      ]);
    });

    it('join a list on the group’s own row', () => {
      const groups = groupsOf(
        read(
          [
            ['external_id', 'constituencies'],
            ['g1', 'c2']
          ],
          'g1',
          ''
        )
      );
      expect(groups[0].item.constituencies).toEqual(['c2', 'c1']);
    });

    it('can be without a row, which places the group where it is named', () => {
      const result = read([['external_id']], '', 'g9');
      const [group] = groupsOf(result);
      expect(group).toMatchObject({
        item: { external_id: 'g9', constituencies: ['c2'] },
        source: { place: { sheet: 'constituencies', row: 3 }, namedOnly: true }
      });
      expect(PROJECT_FORMAT.importSchema.safeParse(result.success && result.patch).success).toBe(true);
    });

    it.each([
      ['g1, g1', 'duplicate_reference'],
      ['["g1"', 'invalid_json_cell'],
      ['#CLEAR', 'clear_not_allowed'],
      ['00000000-0000-4000-8000-000000000001', 'uuid_reference']
    ])('refuse %s at its row and column', (cell, code) => {
      const { issues, places } = read([['external_id'], ['g1']], '', cell);
      expect(issues).toMatchObject([{ code, row: 3, column: 'constituency_groups' }]);
      expect(places[2]).toEqual({ sheet: 'constituencies', row: 3 });
    });
  });

  it('counts blank rows, skips the guide and names the sheets it does not know', () => {
    const read = parseImportSheets(PROJECT_FORMAT, [
      { name: 'guide', rows: [['Fill in'], ['format_version', '1']] },
      {
        name: 'Constituencies',
        rows: [
          ['external_id', 'name.en', ''],
          ['', '', ''],
          ['c1', 'Town', '']
        ]
      },
      { name: 'Notes', rows: [['Call Ann']] }
    ]);
    if (!read.success) throw new Error(JSON.stringify(read.issues));
    expect(read.patch.constituencies[0].source.place).toEqual({ sheet: 'Constituencies', row: 3 });
    expect(read.patch.notices).toEqual([{ code: 'skippedSheets', params: { sheets: ['Notes'] } }]);
  });

  it('places the issue of a row and names the sheet of an issue of a header', () => {
    const bad = parseImportSheets(PROJECT_FORMAT, [
      {
        name: 'questions',
        rows: [
          ['external_id', 'type'],
          ['q1', 'guess']
        ]
      }
    ]);
    expect(bad.issues[0]).toMatchObject({ row: 1, column: 'type' });
    expect(bad.places[0]).toEqual({ sheet: 'questions', row: 2 });

    const unknown = parseImportSheets(PROJECT_FORMAT, [
      {
        name: 'constituencies',
        rows: [
          ['external_id', 'colour'],
          ['c1', 'red']
        ]
      }
    ]);
    expect(unknown).toMatchObject({
      success: false,
      issues: [{ code: 'unknown_column', column: 'colour', params: { sheet: 'constituencies' } }]
    });
  });

  it('refuses a workbook of another version, one without a sheet of the format and a sheet without external ids', () => {
    const rows = [['external_id'], ['c1']];
    function codesOf(sheets: Parameters<typeof parseImportSheets>[1]) {
      return parseImportSheets(PROJECT_FORMAT, sheets).issues.map(({ code }) => code);
    }
    expect(
      codesOf([
        { name: 'guide', rows: [['format_version', '2']] },
        { name: 'constituencies', rows }
      ])
    ).toEqual(['unsupported_version']);
    expect(codesOf([{ name: 'Sheet1', rows }])).toEqual(['unsupported_format']);
    expect(codesOf([{ name: 'constituencies', rows: [['name.en'], ['Town']] }])).toEqual(['missing_column']);
  });
});

describe('text lists', () => {
  it.each([[['a', 'b']], [['a,b', 'c']], [['=1']], [['[x']], [[' a']], [[]]])('round-trips %j', (values) => {
    expect(decodeTextList(encodeTextList(values))).toEqual(values);
  });

  it('refuses a cell that starts as JSON and is not a list', () => {
    expect(decodeTextList('["a"')).toBeUndefined();
    expect(decodeTextList('{"a":1}')).toBeUndefined();
  });
});
