import { describe, expect, it } from 'vitest';
import { allQuestionTypesDocument, storedSnapshot } from './fixtures/storedSnapshot';
import { planQuestionImport } from './planQuestionImport';
import type {
  CategoryPatch,
  ImportPathValue,
  ImportSource,
  QuestionImportPatch,
  QuestionPatch
} from '@openvaa/app-shared';
import type { ImportPlan } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportStoredSnapshot, PlanQuestionImportInput } from './importPlan.type';

const LOCALES = ['en', 'fi'];
const NAME = { en: 'Name', fi: 'Nimi' };

function snapshot(options: Parameters<typeof storedSnapshot>[1] = {}, rename?: Record<string, string>) {
  const doc = allQuestionTypesDocument();
  if (rename)
    doc.questions = doc.questions.map((item) =>
      rename[item.external_id] ? { ...item, external_id: rename[item.external_id] } : item
    );
  return storedSnapshot(doc, { locales: LOCALES, ...options }).snapshot;
}

type Entry<TItem> = { item: TItem; source: ImportSource; paths: Array<ImportPathValue> };

function entry<TItem>(
  item: TItem,
  source: Partial<ImportSource> = {},
  paths: Array<ImportPathValue> = []
): Entry<TItem> {
  return { item, source: { position: 0, columns: {}, empty: [], ...source }, paths };
}

function plan(
  questions: Array<Entry<QuestionPatch>>,
  categories: Array<Entry<CategoryPatch>> = [],
  extra: Partial<PlanQuestionImportInput> & {
    stored?: ImportStoredSnapshot;
    notices?: QuestionImportPatch['notices'];
  } = {}
): ImportPlan {
  const { stored = snapshot(), notices = [], ...rest } = extra;
  return planQuestionImport({
    patch: { format_version: 1, question_categories: categories, questions, notices },
    stored,
    counts: {},
    locales: LOCALES,
    defaultLocale: 'en',
    ...rest
  });
}

function rowOf(result: ImportPlan, externalId: string) {
  return result.rows.find((row) => row.externalId === externalId)!;
}

function codes(result: ImportPlan, externalId: string) {
  return rowOf(result, externalId).notices.map(({ code }) => code);
}

function labelPath(choiceId: string, locale: string, value: string): ImportPathValue {
  return {
    root: 'choices',
    choiceId,
    key: 'label',
    locale,
    path: [choiceId, 'label', locale],
    value,
    column: `choices.${choiceId}.label.${locale}`
  };
}

function newQuestion(externalId: string, fields: Partial<QuestionPatch> = {}): QuestionPatch {
  return { external_id: externalId, type: 'text', category: 'fx-cat-background', name: NAME, ...fields };
}

describe('an updated row keeps its stored status', () => {
  it('ignores a draft cell that differs, with a notice, and never commits draft for an update', () => {
    const result = plan([entry({ external_id: 'fx-q-image', draft: false, name: { en: 'Image' } })]);
    expect(rowOf(result, 'fx-q-image').notices).toEqual([
      { code: 'draftIgnored', params: { kind: 'question', status: 'draft' } }
    ]);
    expect(result.commit?.items.questions).toEqual([
      { external_id: 'fx-q-image', name: { en: 'Image', fi: 'Kampanjakuva' } }
    ]);
  });

  it('says nothing when the cell equals the stored status', () => {
    const result = plan([entry({ external_id: 'fx-q-image', draft: true, name: { en: 'Image' } })]);
    expect(rowOf(result, 'fx-q-image').notices).toEqual([]);
  });
});

describe('a new question is a draft unless its cell says false and it is ready', () => {
  it('makes a question without a draft cell a draft, with a notice', () => {
    const result = plan([entry(newQuestion('new-q', { sort_order: 7 }))]);
    expect(result.commit?.items.questions[0]).toMatchObject({ external_id: 'new-q', draft: true });
    expect(codes(result, 'new-q')).toEqual(['newDraftDefault']);
  });

  it('makes a question with draft true a draft without a notice', () => {
    const result = plan([entry(newQuestion('new-q', { sort_order: 7, draft: true }))]);
    expect(result.commit?.items.questions[0]).toMatchObject({ draft: true });
    expect(codes(result, 'new-q')).toEqual([]);
  });

  it('publishes a ready question with draft false, saying when voters see it', () => {
    const result = plan([
      entry(newQuestion('now-q', { sort_order: 7, draft: false })),
      entry(newQuestion('later-q', { sort_order: 7, draft: false, category: 'fx-cat-other' }), { position: 1 })
    ]);
    expect(result.commit?.items.questions.map(({ draft }) => draft)).toEqual([false, false]);
    expect(rowOf(result, 'now-q').notices).toEqual([{ code: 'newPublished', params: { whenClause: 'now' } }]);
    expect(rowOf(result, 'later-q').notices).toEqual([
      { code: 'newPublished', params: { whenClause: 'category', category: 'fx-cat-other' } }
    ]);
  });

  it('refuses a question with draft false that is not ready, and blocks the whole commit', () => {
    const result = plan([
      entry(newQuestion('new-q', { sort_order: 7, draft: false, name: { en: 'Only English' } }), {
        row: 2,
        columns: { draft: 'draft' }
      }),
      entry({ external_id: 'fx-q-text', name: { fi: 'Muutettu' } }, { position: 1, row: 3 })
    ]);
    expect(rowOf(result, 'new-q').outcome).toBe('error');
    expect(rowOf(result, 'new-q').issues).toEqual([
      {
        code: 'not_ready',
        path: ['questions', 0, 'draft'],
        row: 2,
        column: 'draft',
        params: { reasons: [{ code: 'nameMissing', locales: ['fi'] }] }
      }
    ]);
    expect(result.commit).toBeNull();
  });
});

describe('a new category follows the same rule', () => {
  it('publishes a ready category and counts the questions it makes public', () => {
    const result = plan(
      [
        entry(newQuestion('pub-q', { category: 'new-cat', draft: false, sort_order: 1 })),
        entry(newQuestion('draft-q', { category: 'new-cat', draft: true, sort_order: 2 }), { position: 1 })
      ],
      [entry({ external_id: 'new-cat', name: NAME, draft: false, sort_order: 9 })]
    );
    expect(result.commit?.items.question_categories).toEqual([
      { external_id: 'new-cat', name: NAME, draft: false, sort_order: 9 }
    ]);
    expect(rowOf(result, 'new-cat').notices).toEqual([{ code: 'categoryPublishes', params: { count: 1 } }]);
    expect(rowOf(result, 'pub-q').notices).toEqual([{ code: 'newPublished', params: { whenClause: 'now' } }]);
  });

  it('refuses a category that is not ready itself', () => {
    const result = plan([], [entry({ external_id: 'new-cat', name: { en: 'X' }, draft: false, sort_order: 9 })]);
    expect(rowOf(result, 'new-cat').issues).toEqual([
      {
        code: 'not_ready',
        path: ['question_categories', 0, 'draft'],
        params: { reasons: [{ code: 'nameMissing', locales: ['fi'] }] }
      }
    ]);
    expect(result.commit).toBeNull();
  });

  it('refuses a category with a published question in it that is not ready', () => {
    const result = plan(
      [entry({ external_id: 'fx-q-number', category: 'new-cat' })],
      [entry({ external_id: 'new-cat', name: NAME, draft: false, sort_order: 9 })],
      { stored: snapshot({ questionColumns: { 'fx-q-number': { short_name: { en: 'Age' } } } }) }
    );
    expect(rowOf(result, 'new-cat').issues[0]).toMatchObject({
      code: 'not_ready',
      params: { reasons: [{ code: 'questionsNotReady', questionIds: ['fx-q-number'] }] }
    });
    expect(result.commit).toBeNull();
  });
});

describe('a missing category is created as a draft', () => {
  it('creates one draft category after the last one, noting the closest existing id', () => {
    const result = plan([
      entry(newQuestion('q1', { category: 'fx-cat-econmy', sort_order: 1 })),
      entry(newQuestion('q2', { category: 'fx-cat-econmy', sort_order: 2 }), { position: 1 })
    ]);
    expect(result.rows[0]).toMatchObject({ kind: 'autoCategory', externalId: 'fx-cat-econmy', outcome: 'create' });
    expect(result.rows.filter(({ kind }) => kind === 'autoCategory')).toHaveLength(1);
    expect(result.commit?.items.question_categories).toEqual([
      { external_id: 'fx-cat-econmy', draft: true, sort_order: 4 }
    ]);
    expect(result.commit?.versions[0]).toEqual({ kind: 'category', external_id: 'fx-cat-econmy', updated_at: null });
    expect(rowOf(result, 'q1').notices).toContainEqual({
      code: 'autoCategory',
      params: { category: 'fx-cat-econmy', closest: 'fx-cat-economy' }
    });
    expect(result.summary).toMatchObject({ autoCategories: 1 });
    expect(result.summary.create).toBe(3);
  });

  it('says when no existing id is similar', () => {
    const result = plan([entry(newQuestion('q1', { category: 'zzzzzzzzzz', sort_order: 1 }))]);
    expect(rowOf(result, 'q1').notices).toContainEqual({
      code: 'autoCategoryNoMatch',
      params: { category: 'zzzzzzzzzz' }
    });
  });
});

describe('order keys', () => {
  it('appends new questions without a key in file order, and new categories after the last one', () => {
    const result = plan(
      [entry(newQuestion('q1', { draft: true })), entry(newQuestion('q2', { draft: true }), { position: 1 })],
      [
        entry({ external_id: 'c1', name: NAME, draft: true }),
        entry({ external_id: 'c2', name: NAME, draft: true }, { position: 1 })
      ]
    );
    expect(result.commit?.items.questions.map(({ sort_order }) => sort_order)).toEqual([7, 8]);
    expect(result.commit?.items.question_categories.map(({ sort_order }) => sort_order)).toEqual([4, 5]);
    expect(rowOf(result, 'q1').notices).toEqual([
      { code: 'sortOrderAppended', params: { category: 'fx-cat-background' } }
    ]);
    expect(rowOf(result, 'c1').notices).toEqual([{ code: 'sortOrderAppendedCategory', params: {} }]);
  });

  it('keeps an update key without a cell and writes a given key as given', () => {
    const result = plan([
      entry({ external_id: 'fx-q-text', name: { fi: 'Uusi' } }),
      entry({ external_id: 'fx-q-number', sort_order: 2.5 }, { position: 1 })
    ]);
    expect(result.commit?.items.questions).toEqual([
      { external_id: 'fx-q-text', name: { en: 'Describe yourself', fi: 'Uusi' } },
      { external_id: 'fx-q-number', sort_order: 2.5 }
    ]);
  });

  it('refuses a new row when no key fits after the last one', () => {
    const result = plan([
      entry({ external_id: 'fx-q-boolean', sort_order: 1e20 }),
      entry(newQuestion('q1', { draft: true }), { position: 1 })
    ]);
    expect(rowOf(result, 'q1').issues).toEqual([{ code: 'invalid_number', path: ['questions', 1, 'sort_order'] }]);
    expect(result.commit).toBeNull();
  });
});

describe('notices for every detectable pitfall', () => {
  it('notes empty cells over non-empty stored values the token could clear', () => {
    const result = plan(
      [
        entry({ external_id: 'fx-q-text' }, { row: 2, empty: ['info.fi', 'short_name.fi'] }),
        entry({ external_id: 'fx-q-ordinal' }, { row: 3, position: 1, empty: ['choices.1.label.fi'] })
      ],
      [entry({ external_id: 'fx-cat-economy' }, { row: 1, empty: ['color', 'subtype', 'category_type'] })]
    );
    expect(rowOf(result, 'fx-q-text').notices).toEqual([
      {
        code: 'emptyOverStored',
        params: { ref: { at: 'locale', field: 'info', locale: 'fi' }, token: '#CLEAR' },
        column: 'info.fi'
      }
    ]);
    expect(rowOf(result, 'fx-q-ordinal').notices).toEqual([
      {
        code: 'emptyOverStored',
        params: { ref: { at: 'choiceLabel', choiceId: '1', locale: 'fi' }, token: '#CLEAR' },
        column: 'choices.1.label.fi'
      }
    ]);
    expect(rowOf(result, 'fx-cat-economy').notices).toEqual([
      { code: 'emptyOverStored', params: { ref: { at: 'field', field: 'color' }, token: '#CLEAR' }, column: 'color' },
      {
        code: 'emptyOverStored',
        params: { ref: { at: 'field', field: 'subtype' }, token: '#CLEAR' },
        column: 'subtype'
      }
    ]);
    expect(result.summary).toMatchObject({ unchanged: 3, notices: 4 });
  });

  it('notes a digits-only id that differs from a stored one by leading zeros', () => {
    const stored = snapshot({}, { 'fx-q-boolean': '007' });
    const result = plan([entry(newQuestion('7', { draft: true, sort_order: 9 }))], [], { stored });
    expect(rowOf(result, '7').notices).toEqual([{ code: 'digitsId', params: { id: '7', stored: '007' } }]);
  });

  it('puts parse notices on their rows and the file', () => {
    const result = plan(
      [
        entry({ external_id: 'fx-q-number', sort_order: 2.5 }, { row: 2 }),
        entry(newQuestion('1.2E+15', { draft: true, sort_order: 1 }), { position: 1 })
      ],
      [],
      {
        notices: [
          { code: 'decimalComma', row: 2, column: 'sort_order', params: { value: '2,5', number: 2.5 } },
          { code: 'scientificId', params: { external_id: '1.2E+15' } },
          { code: 'unservedLocales', params: { languages: ['sv'] } }
        ]
      }
    );
    expect(rowOf(result, 'fx-q-number').notices).toEqual([
      { code: 'decimalComma', column: 'sort_order', params: { value: '2,5', number: 2.5 } }
    ]);
    expect(codes(result, '1.2E+15')).toContain('scientificId');
    expect(result.fileNotices).toEqual([{ code: 'unservedLocales', params: { languages: ['sv'] } }]);
  });

  it('notes a clear of a value that is already empty', () => {
    const result = plan([entry({ external_id: 'fx-q-text', short_name: '#CLEAR' })]);
    expect(rowOf(result, 'fx-q-text').notices).toEqual([
      { code: 'clearOnEmptyStored', params: { ref: { at: 'field', field: 'short_name' } } }
    ]);
  });
});

describe('a clear may not leave a published row not ready', () => {
  it('refuses a locale clear that leaves a published question not ready', () => {
    const result = plan([
      entry(
        { external_id: 'fx-q-ordinal', short_name: { fi: '#CLEAR' } },
        { row: 5, columns: { 'short_name.fi': 'short_name.fi' } }
      )
    ]);
    expect(rowOf(result, 'fx-q-ordinal').issues).toEqual([
      { code: 'clear_required', path: ['questions', 0, 'short_name', 'fi'], row: 5, column: 'short_name.fi' }
    ]);
  });

  it('allows the same clear on a draft', () => {
    const result = plan([entry({ external_id: 'fx-q-image', name: { fi: '#CLEAR' } })]);
    expect(rowOf(result, 'fx-q-image').outcome).toBe('update');
  });
});

describe('a published row may not lack more than it does', () => {
  const INCOMPLETE = { code: 'published_incomplete', path: ['questions', 0] };

  it('refuses a question that gets a text in one language only, once and with the reasons', () => {
    const result = plan([
      entry({ external_id: 'fx-q-number', short_name: { en: 'Age' }, info: { fi: 'Tausta' } }, { row: 4 })
    ]);
    expect(rowOf(result, 'fx-q-number').issues).toEqual([
      {
        ...INCOMPLETE,
        row: 4,
        params: {
          reasons: [
            { code: 'fieldMissing', field: 'short_name', locales: ['fi'] },
            { code: 'fieldMissing', field: 'info', locales: ['en'] }
          ]
        }
      }
    ]);
    expect(result.commit).toBeNull();
  });

  it('leaves out what a cleared cell already explains', () => {
    const result = plan([
      entry({ external_id: 'fx-q-ordinal', short_name: { fi: '#CLEAR' }, info: { en: 'Background' } })
    ]);
    expect(rowOf(result, 'fx-q-ordinal').issues).toEqual([
      { code: 'clear_required', path: ['questions', 0, 'short_name', 'fi'] },
      { ...INCOMPLETE, params: { reasons: [{ code: 'fieldMissing', field: 'info', locales: ['fi'] }] } }
    ]);
  });

  it('allows a change of a question that keeps what it lacks already', () => {
    const stored = snapshot({ questionColumns: { 'fx-q-number': { short_name: { en: 'Age' } } } });
    const result = plan([entry({ external_id: 'fx-q-number', short_name: { en: 'Years' } })], [], { stored });
    expect(rowOf(result, 'fx-q-number').outcome).toBe('update');
  });

  it('allows the same text on a draft', () => {
    const result = plan([entry({ external_id: 'fx-q-image', short_name: { en: 'Image' } })]);
    expect(rowOf(result, 'fx-q-image').outcome).toBe('update');
  });

  it('refuses a category for its own texts, and never for its questions', () => {
    const stored = snapshot({ questionColumns: { 'fx-q-number': { short_name: { en: 'Age' } } } });
    const short_name = { en: 'About', fi: 'Tausta' };
    const complete = plan([], [entry({ external_id: 'fx-cat-background', short_name })], { stored });
    expect(rowOf(complete, 'fx-cat-background').issues).toEqual([]);
    const lacking = plan([], [entry({ external_id: 'fx-cat-background', short_name: { en: 'About' } })], { stored });
    expect(rowOf(lacking, 'fx-cat-background').issues).toEqual([
      {
        code: 'published_incomplete',
        path: ['question_categories', 0],
        params: { reasons: [{ code: 'fieldMissing', field: 'short_name', locales: ['fi'] }] }
      }
    ]);
  });
});

describe('a semantic change to an answered question needs confirmation', () => {
  function relabel() {
    return entry({ external_id: 'fx-q-ordinal' }, {}, [labelPath('1', 'en', 'Strongly disagree')]);
  }

  it('lists the change with the counts and confirms it in the commit', () => {
    const result = plan([relabel()], [], { counts: { 'fx-q-ordinal': { candidates: 3, organizations: 1 } } });
    const row = rowOf(result, 'fx-q-ordinal');
    expect(row.outcome).toBe('update');
    expect(row.confirm).toEqual({
      changes: [
        { code: 'choiceLabel', position: 1, id: '1', label: { en: 'Strongly disagree', fi: 'Täysin eri mieltä' } }
      ],
      wording: [],
      counts: { candidates: 3, organizations: 1 }
    });
    expect(result.confirmSet).toEqual(['fx-q-ordinal']);
    expect(result.commit?.confirmed).toEqual(['fx-q-ordinal']);
    expect(result.summary).toMatchObject({ update: 1, confirm: 1 });
  });

  it('asks for a new wording too, without stating a change of meaning in the commit', () => {
    const result = plan([entry({ external_id: 'fx-q-text', name: { en: 'Who are you?' } })], [], {
      counts: { 'fx-q-text': { candidates: 3, organizations: 1 } }
    });
    expect(rowOf(result, 'fx-q-text').confirm).toEqual({
      changes: [],
      wording: ['name'],
      counts: { candidates: 3, organizations: 1 }
    });
    expect(result.confirmSet).toEqual(['fx-q-text']);
    expect(result.commit?.confirmed).toEqual([]);
  });

  it('asks when the answers could not be counted, and not when there are none', () => {
    expect(rowOf(plan([relabel()], [], { counts: { 'fx-q-ordinal': null } }), 'fx-q-ordinal').confirm).toEqual(
      expect.objectContaining({ counts: null })
    );
    expect(
      rowOf(plan([relabel()], [], { counts: { 'fx-q-ordinal': { candidates: 0, organizations: 0 } } }), 'fx-q-ordinal')
        .confirm
    ).toBeUndefined();
  });

  it('does not ask for a filled-in translation', () => {
    const doc = allQuestionTypesDocument();
    const ordinal = doc.questions.find(({ external_id }) => external_id === 'fx-q-ordinal')!;
    const stored = snapshot({
      questionColumns: {
        'fx-q-ordinal': {
          choices: ordinal.choices!.map((choice) =>
            choice.id === '1' ? { ...choice, label: { en: 'Fully disagree' } } : choice
          )
        }
      }
    });
    const result = plan([entry({ external_id: 'fx-q-ordinal' }, {}, [labelPath('1', 'fi', 'Täysin eri')])], [], {
      stored,
      counts: { 'fx-q-ordinal': { candidates: 3, organizations: 1 } }
    });
    expect(rowOf(result, 'fx-q-ordinal').outcome).toBe('update');
    expect(result.confirmSet).toEqual([]);
  });
});

describe('a new type of a category with answered questions needs confirmation', () => {
  const CATEGORY = 'fx-cat-background';
  const stored = snapshot();
  const { id, item } = stored.categories.find((category) => category.item.external_id === CATEGORY)!;
  const from = item.category_type ?? 'opinion';
  const to = from === 'opinion' ? 'info' : 'opinion';
  const retyped = [entry<CategoryPatch>({ external_id: CATEGORY, category_type: to })];
  const ids = stored.questions
    .filter(({ editorRow }) => editorRow.category_id === id)
    .map((question) => question.item.external_id);
  const NONE = Object.fromEntries(ids.map((externalId) => [externalId, { candidates: 0, organizations: 0 }]));
  const SOME = { ...NONE, [ids[0]]: { candidates: 3, organizations: 1 } };

  it.each([
    ['the answered question is not in the file', []],
    ['the file leaves the answered question as it is', [entry({ external_id: ids[0] })]]
  ])('asks when %s', (_, questions) => {
    const result = plan(questions, retyped, { counts: SOME });
    expect(rowOf(result, CATEGORY).confirm).toEqual({
      changes: [{ code: 'categoryType', from, to }],
      wording: [],
      counts: { candidates: 3, organizations: 1 }
    });
    expect(result.confirmSet).toContain(CATEGORY);
    expect(result.commit?.confirmed).toContain(CATEGORY);
  });

  it('asks when the answers could not be counted, and not when there are none', () => {
    const uncounted = plan([], retyped, { counts: { ...NONE, [ids[0]]: null } });
    expect(rowOf(uncounted, CATEGORY).confirm).toEqual(expect.objectContaining({ counts: null }));
    expect(plan([], retyped, { counts: NONE }).confirmSet).toEqual([]);
  });

  it('does not ask when the type stays', () => {
    const renamed = [entry<CategoryPatch>({ external_id: CATEGORY, name: { en: 'About you' } })];
    expect(plan([], renamed, { counts: SOME }).confirmSet).toEqual([]);
  });
});

describe('the server verdicts', () => {
  it('refuses a question whose answers would not fit, even when its change is semantic', () => {
    const result = plan([entry({ external_id: 'fx-q-ordinal' }, {}, [labelPath('1', 'en', 'X')])], [], {
      counts: { 'fx-q-ordinal': { candidates: 3, organizations: 1 } },
      answersFit: { 'fx-q-ordinal': false }
    });
    expect(rowOf(result, 'fx-q-ordinal').issues).toEqual([{ code: 'refused_answers', path: ['questions', 0] }]);
    expect(result.confirmSet).toEqual([]);
    expect(result.summary).toMatchObject({ errors: 1, update: 0 });
  });

  it('takes no row refusals: the server reports only the answer fit', () => {
    const result = planQuestionImport({
      patch: {
        format_version: 1,
        question_categories: [],
        questions: [entry({ external_id: 'fx-q-text', name: { fi: 'X' } })],
        notices: []
      },
      stored: snapshot(),
      counts: {},
      locales: LOCALES,
      defaultLocale: 'en',
      // @ts-expect-error -- the planner's input has no refusals
      refusals: { 'question:fx-q-text': 'refused_row' }
    });
    expect(rowOf(result, 'fx-q-text').issues).toEqual([]);
  });
});
