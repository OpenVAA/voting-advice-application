import {
  flattenTable,
  parseImportJson,
  parseImportTable,
  QUESTION_FORMAT,
  readCsv,
  writeCsv
} from '@openvaa/app-shared';
import { QUESTION_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { allQuestionTypesDocument, storedSnapshot } from './fixtures/storedSnapshot';
import { planQuestionImport } from './planQuestionImport';
import type {
  CategoryPatch,
  ImportPathValue,
  ImportSource,
  QuestionImportPatch,
  QuestionPatch,
  TableExpansion
} from '@openvaa/app-shared';
import type { ImportStoredSnapshot, PlanQuestionImportInput } from './importPlan.type';

const LOCALES = ['en', 'fi', 'sv'];

/** The fixture's rows as stored, with a job key the file never carries and an empty stored translation. */
function fixture() {
  const doc = allQuestionTypesDocument();
  const text = doc.questions.find(({ external_id }) => external_id === 'fx-q-text')!;
  return storedSnapshot(doc, {
    locales: LOCALES,
    questionColumns: {
      'fx-q-text': {
        custom_data: { ...text.custom_data, jobs: { questionInfo: { status: 'completed' } } },
        name: { ...text.name!, sv: '' }
      }
    }
  });
}

function plan(patch: QuestionImportPatch, stored: ImportStoredSnapshot, extra: Partial<PlanQuestionImportInput> = {}) {
  return planQuestionImport({ patch, stored, counts: {}, locales: LOCALES, defaultLocale: 'en', ...extra });
}

type Entry<TItem> = { item: TItem; source: ImportSource; paths: Array<ImportPathValue> };

function entry<TItem>(
  item: TItem,
  source: Partial<ImportSource> = {},
  paths: Array<ImportPathValue> = []
): Entry<TItem> {
  return { item, source: { position: 0, columns: {}, empty: [], ...source }, paths };
}

function patchOf(
  questions: Array<Entry<QuestionPatch>> = [],
  categories: Array<Entry<CategoryPatch>> = [],
  notices: QuestionImportPatch['notices'] = []
): QuestionImportPatch {
  return { format_version: 1, question_categories: categories, questions, notices };
}

function csvPatch(doc: ReturnType<typeof fixture>['exported'], expansion: TableExpansion): QuestionImportPatch {
  const read = readCsv(writeCsv(flattenTable(QUESTION_FORMAT, doc, { locales: LOCALES, expansion })));
  if (!read.success) throw new Error(read.code);
  const parsed = parseImportTable(QUESTION_FORMAT, read.rows, { locales: LOCALES, delimiter: read.delimiter });
  if (!parsed.success || parsed.issues.length) throw new Error(JSON.stringify(parsed.issues));
  return parsed.patch;
}

describe('planQuestionImport: an unchanged export plans to nothing', () => {
  const { snapshot, exported } = fixture();
  const jsonParse = parseImportJson(QUESTION_FORMAT, JSON.parse(JSON.stringify(exported)), { locales: LOCALES });
  if (!jsonParse.success) throw new Error('fixture JSON does not parse');
  const files: Array<[string, QuestionImportPatch]> = [
    ['json', jsonParse.patch],
    ['csv default', csvPatch(exported, 'default')],
    ['csv all', csvPatch(exported, 'all')],
    ['csv none', csvPatch(exported, 'none')]
  ];

  it.each(files)('%s: every row is unchanged and there is no commit', (_, patch) => {
    const result = plan(patch, snapshot);
    expect(result.rows.map(({ externalId, outcome, issues }) => ({ externalId, outcome, issues }))).toEqual(
      [...exported.question_categories, ...exported.questions].map(({ external_id }) => ({
        externalId: external_id,
        outcome: 'unchanged',
        issues: []
      }))
    );
    expect(result.rows.every(({ changes }) => changes.length === 0)).toBe(true);
    expect(result.commit).toBeNull();
    expect(result.summary).toMatchObject({ create: 0, update: 0, errors: 0, unchanged: 13 });
    expect(result.absentCount).toBe(0);
    const types = new Set(exported.questions.map(({ type }) => type));
    expect([...types].sort()).toEqual(Object.values(QUESTION_TYPE).sort());
  });
});

describe('planQuestionImport: match, merge, validate and commit', () => {
  it('updates one locale of a name and commits the merged name alone with its version', () => {
    const { snapshot } = fixture();
    const result = plan(
      patchOf([
        entry({ external_id: 'fx-q-text', name: { sv: 'Beskriv dig' } }, { row: 2, columns: { 'name.sv': 'name.sv' } })
      ]),
      snapshot
    );
    const row = result.rows.find(({ externalId }) => externalId === 'fx-q-text')!;
    expect(row.outcome).toBe('update');
    expect(row.changes).toEqual([
      { ref: { at: 'locale', field: 'name', locale: 'sv' }, before: undefined, after: 'Beskriv dig' }
    ]);
    expect(result.commit?.items).toEqual({
      question_categories: [],
      questions: [
        { external_id: 'fx-q-text', name: { en: 'Describe yourself', fi: 'Kuvaile itseäsi', sv: 'Beskriv dig' } }
      ]
    });
    expect(result.commit?.versions).toEqual([
      { kind: 'question', external_id: 'fx-q-text', updated_at: snapshot.questions[0].editorRow.updated_at }
    ]);
    expect(result.absentCount).toBe(12);
    expect(result.summary).toMatchObject({ create: 0, update: 1, unchanged: 0, errors: 0 });
  });

  it('refuses a merged question the document schema refuses, at the type column when the type came from the file', () => {
    const { snapshot } = fixture();
    const result = plan(
      patchOf([
        entry({ external_id: 'fx-q-text', type: 'singleChoiceOrdinal' }, { row: 4, columns: { type: 'type' } })
      ]),
      snapshot
    );
    const row = result.rows[0];
    expect(row.outcome).toBe('error');
    expect(row.issues).toEqual([{ code: 'choices_required', path: ['questions', 0, 'type'], row: 4, column: 'type' }]);
    expect(result.commit).toBeNull();
  });

  it('locates an issue of a stored value at the row alone', () => {
    const { snapshot } = fixture();
    const result = plan(
      patchOf([
        entry(
          {
            external_id: 'fx-q-ranking',
            choices: [
              { id: 'growth', label: { en: 'Growth' } },
              { id: 'equality', label: { en: 'Equality' } }
            ]
          },
          { row: 7, position: 3, columns: { choices: 'choices' } }
        )
      ]),
      snapshot
    );
    expect(result.rows[0].outcome).toBe('error');
    expect(result.rows[0].issues).toEqual([{ code: 'invalid_selection_bounds', path: ['questions', 3], row: 7 }]);
  });

  it('refuses a create without a type and an unsafe number range', () => {
    const { snapshot } = fixture();
    const result = plan(
      patchOf([
        entry({ external_id: 'new-q', category: 'fx-cat-background', name: { en: 'A', fi: 'B', sv: 'C' } }),
        entry(
          {
            external_id: 'new-number',
            type: 'number',
            category: 'fx-cat-background',
            name: { en: 'A', fi: 'B', sv: 'C' },
            custom_data: { min: 3, max: 3 },
            sort_order: 9,
            draft: true
          },
          { position: 1 }
        )
      ]),
      snapshot
    );
    expect(result.rows[0].outcome).toBe('error');
    expect(result.rows[0].issues).toEqual([
      expect.objectContaining({ code: 'invalid_type', path: ['questions', 0, 'type'] })
    ]);
    expect(result.rows[1].outcome).toBe('error');
    expect(result.rows[1].issues).toEqual([{ code: 'zero_value_range', path: ['questions', 1, 'custom_data', 'max'] }]);
  });

  it('refuses a scope reference the project lacks', () => {
    const { snapshot } = fixture();
    const result = plan(patchOf([entry({ external_id: 'fx-q-text', elections: ['e9'] })]), snapshot);
    expect(result.rows[0].outcome).toBe('error');
    expect(result.rows[0].issues).toEqual([
      { code: 'unresolved_reference', path: ['questions', 0, 'elections', 0], params: { id: 'e9' } }
    ]);
  });

  it('refuses both rows of a duplicate external id', () => {
    const { snapshot } = fixture();
    const result = plan(
      patchOf([
        entry({ external_id: 'fx-q-text', name: { sv: 'A' } }, { row: 2 }),
        entry({ external_id: 'fx-q-text', name: { sv: 'B' } }, { row: 3, position: 1 })
      ]),
      snapshot
    );
    expect(result.rows.map(({ outcome }) => outcome)).toEqual(['error', 'error']);
    expect(result.rows[1].issues).toEqual([
      {
        code: 'duplicate_external_id',
        path: ['questions', 1, 'external_id'],
        row: 3,
        params: { external_id: 'fx-q-text' }
      }
    ]);
    expect(result.summary.errors).toBe(2);
    expect(result.commit).toBeNull();
  });

  it('records the version of every touched row and never commits a project, a row id, an image or a version', () => {
    const { snapshot } = fixture();
    const result = plan(
      patchOf(
        [
          entry({ external_id: 'fx-q-number', name: { sv: 'Ålder' } }),
          entry(
            {
              external_id: 'new-text',
              type: 'text',
              category: 'new-cat',
              name: { en: 'A', fi: 'B', sv: 'C' },
              sort_order: 1,
              draft: true
            },
            { position: 1 }
          )
        ],
        [entry({ external_id: 'new-cat', name: { en: 'N', fi: 'N', sv: 'N' }, sort_order: 10, draft: true })]
      ),
      snapshot
    );
    expect(result.rows.map(({ outcome }) => outcome)).toEqual(['create', 'update', 'create']);
    expect(result.commit?.versions).toEqual([
      { kind: 'category', external_id: 'new-cat', updated_at: null },
      { kind: 'question', external_id: 'fx-q-number', updated_at: snapshot.questions[1].editorRow.updated_at },
      { kind: 'question', external_id: 'new-text', updated_at: null }
    ]);
    expect(result.commit?.items.questions[1]).toMatchObject({ category: { external_id: 'new-cat' } });
    const items = [...result.commit!.items.question_categories, ...result.commit!.items.questions];
    for (const item of items)
      for (const key of ['project_id', 'id', 'image', 'updated_at']) expect(Object.keys(item)).not.toContain(key);
  });
});

describe('planQuestionImport: stored text in locales the project does not serve', () => {
  const { snapshot, exported } = fixture();
  const jsonParse = parseImportJson(QUESTION_FORMAT, JSON.parse(JSON.stringify(exported)), { locales: LOCALES });
  if (!jsonParse.success) throw new Error('fixture JSON does not parse');

  it('adds one file notice naming the left-out locales and leaves the commit alone', () => {
    const result = plan(jsonParse.patch, { ...snapshot, unservedLocales: ['da'] });
    expect(result.fileNotices.filter(({ code }) => code === 'storedUnservedLocales')).toEqual([
      { code: 'storedUnservedLocales', params: { languages: ['da'] } }
    ]);
    expect(result.summary.notices).toBe(plan(jsonParse.patch, snapshot).summary.notices + 1);
    expect(result.commit).toBeNull();
  });

  it.each([[[]], [undefined]])('adds no such notice for %j', (unservedLocales) => {
    const result = plan(jsonParse.patch, { ...snapshot, unservedLocales });
    expect(result.fileNotices.some(({ code }) => code === 'storedUnservedLocales')).toBe(false);
  });
});
