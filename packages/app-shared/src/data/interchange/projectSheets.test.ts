/**
 * The workbook form of a project: which sheets and columns it has, and that its sheets read back as the rows they hold, with the place of each problem.
 */

import { describe, expect, it } from 'vitest';
import { parseImportSheets } from './core/sheets';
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

  it('has no party column for candidates when only other elections nominate parties', () => {
    const [election] = SET_UP.elections;
    const elections = [
      { ...election, nomination_shape: 'candidate_only' },
      { ...election, external_id: 'election-2', nomination_shape: 'organization_only' }
    ];
    const sheets = projectSheets({ ...SET_UP, elections }, { locales: LOCALES });
    expect(headerOf(sheets, 'organizations')).toContain('nominations.1.election');
    expect(headerOf(sheets, 'candidates')).toContain('nominations.1.election');
    expect(headerOf(sheets, 'candidates')).not.toContain('nominations.1.organization');
  });

  it('has nomination columns for each election that admits the entity type', () => {
    const [election] = SET_UP.elections;
    const elections = [election, { ...election, external_id: 'election-2', nomination_shape: 'candidate_only' }];
    for (const extended of [false, true]) {
      const sheets = projectSheets({ ...SET_UP, elections }, { locales: LOCALES, extended });
      expect(headerOf(sheets, 'candidates')).toContain('nominations.2.election');
      expect(headerOf(sheets, 'candidates')).not.toContain('nominations.3.election');
      expect(headerOf(sheets, 'organizations')).toContain('nominations.1.election');
      expect(headerOf(sheets, 'organizations')).not.toContain('nominations.2.election');
    }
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

  it('has an answer column only where the entity can answer the question', () => {
    const [category] = FILLED.question_categories;
    const [question] = FILLED.questions;
    const sheets = projectSheets(
      {
        ...FILLED,
        question_categories: [category, { ...category, external_id: 'parties', entity_type: ['organization'] }],
        questions: [
          { ...question, external_id: 'q1', entity_type: ['organization'] },
          { ...question, external_id: 'q2', entity_type: ['candidate'] },
          { ...question, external_id: 'q3', category: 'parties', entity_type: [] },
          { ...question, external_id: 'q4', type: 'image', choices: undefined }
        ]
      },
      { locales: LOCALES }
    );
    function answersOf(name: string) {
      return headerOf(sheets, name)?.filter((text) => text.startsWith('answers.'));
    }
    expect(answersOf('organizations')).toEqual(['answers.q1', 'answers.q3']);
    expect(answersOf('candidates'), 'the stored answer to q1 keeps its column').toEqual(['answers.q2', 'answers.q1']);
  });

  it('keeps the choices cell of a question whose choices are in another order than the columns', () => {
    const choices = [...FILLED.questions[0].choices].reverse();
    const sheets = projectSheets({ ...FILLED, questions: [{ ...FILLED.questions[0], choices }] }, { locales: LOCALES });
    expect(headerOf(sheets, 'questions')).toContain('choices');
  });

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
});
