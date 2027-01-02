import { describe, expect, it } from 'vitest';
import { groupQuestionsByCategory } from './groupQuestions';
import { buildQuestionList, contradictedBy, effectiveScope, effectiveStatus } from './listModel';
import { arrangementOf } from './reorderModel';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { QuestionListQuery } from './listQuery';

const VERSION = '2026-12-13T10:00:00.123456+00:00';
const E1 = 'eeeeeeee-0000-4000-8000-000000000001';
const E2 = 'eeeeeeee-0000-4000-8000-000000000002';
const K1 = 'cccccccc-0000-4000-8000-000000000001';
const K2 = 'cccccccc-0000-4000-8000-000000000002';

/** A category id from a number. */
function catId(n: number): string {
  return `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
}

/** A question id from a number. */
function qId(n: number): string {
  return `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;
}

/** A published opinion category, with the given overrides. */
function category(n: number, overrides: Partial<AdminQuestionCategoryRow> = {}): AdminQuestionCategoryRow {
  return {
    id: catId(n),
    external_id: null,
    name: { en: `Category ${n}` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: n,
    draft: false,
    updated_at: VERSION,
    category_type: 'opinion',
    ...overrides
  };
}

/** A published text question in category `cat`, with the given overrides. */
function question(n: number, cat: number, overrides: Partial<AdminQuestionRow> = {}): AdminQuestionRow {
  return {
    id: qId(n),
    external_id: null,
    name: { en: `Question ${n}` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: n,
    draft: false,
    updated_at: VERSION,
    category_id: catId(cat),
    type: 'text',
    choices: null,
    ...overrides
  };
}

/** The list for the given rows and filters. */
function build(
  categories: Array<AdminQuestionCategoryRow>,
  questions: Array<AdminQuestionRow>,
  query: QuestionListQuery = {},
  counts: Parameters<typeof buildQuestionList>[0]['counts'] = {}
) {
  const arrangement = arrangementOf(categories, questions);
  return buildQuestionList({ categories, questions, arrangement, counts, query, locale: 'en', typeName: String });
}

/** The numbers of the questions listed, in order. */
function shape({ rows }: ReturnType<typeof buildQuestionList>): Array<number> {
  return rows.map(({ id }) => Number(id.slice(-12)));
}

describe('effectiveStatus', () => {
  it('is visible when neither is a draft', () => {
    expect(effectiveStatus({ draft: false }, { draft: false })).toBe('visible');
  });

  it('is draft when the question is a draft, whatever its category', () => {
    expect(effectiveStatus({ draft: true }, { draft: false })).toBe('draft');
    expect(effectiveStatus({ draft: true }, { draft: true })).toBe('draft');
  });

  it('is hidden by its category when only the category is a draft', () => {
    expect(effectiveStatus({ draft: false }, { draft: true })).toBe('hiddenByCategory');
  });
});

describe('groupQuestionsByCategory', () => {
  it('groups questions by category, each in stored order, nulls last, then id', () => {
    const groups = groupQuestionsByCategory([
      question(3, 1, { sort_order: null }),
      question(2, 2),
      question(4, 1, { sort_order: 0 }),
      question(1, 1, { sort_order: null })
    ]);
    expect([...groups.keys()].sort()).toEqual([catId(1), catId(2)]);
    expect(groups.get(catId(1))?.map(({ id }) => id)).toEqual([qId(4), qId(1), qId(3)]);
    expect(groups.get(catId(2))?.map(({ id }) => id)).toEqual([qId(2)]);
  });
});

describe('buildQuestionList', () => {
  const STATUSES = [question(1, 1), question(2, 1, { draft: true }), question(3, 2)];
  const WITH_DRAFT = [category(1), category(2, { draft: true })];

  it('lists the questions category by category, both by sort order, nulls last, then id', () => {
    const list = build(
      [category(3, { sort_order: null }), category(2, { sort_order: 5 }), category(1, { sort_order: 5 })],
      [question(4, 1, { sort_order: null }), question(3, 1, { sort_order: 1 }), question(2, 2)]
    );
    expect(list.categories.map(({ id }) => id)).toEqual([catId(1), catId(2), catId(3)]);
    expect(shape(list)).toEqual([3, 4, 2]);
    expect(list.total).toBe(3);
  });

  it('puts a question in the category it is arranged in, whatever the stored one', () => {
    const categories = [category(1), category(2, { draft: true })];
    const list = buildQuestionList({
      categories,
      questions: [question(1, 1)],
      arrangement: {
        categories: [
          { id: catId(2), questionIds: [qId(1)] },
          { id: catId(1), questionIds: [] }
        ]
      },
      counts: null,
      query: {},
      locale: 'en',
      typeName: String
    });
    expect(list.categories.map(({ id }) => id)).toEqual([catId(2), catId(1)]);
    expect(list.rows).toMatchObject([{ category: { id: catId(2) }, status: 'hiddenByCategory', answers: null }]);
  });

  it('counts no answers for a question without an entry', () => {
    const counts = { [qId(1)]: { candidates: 2, organizations: 1 } };
    expect(
      build([category(1)], [question(1, 1), question(2, 1)], {}, counts).rows.map(({ answers }) => answers)
    ).toEqual([counts[qId(1)], { candidates: 0, organizations: 0 }]);
  });

  it('matches any of the chosen statuses', () => {
    expect(shape(build(WITH_DRAFT, STATUSES, { status: ['visible'] }))).toEqual([1]);
    expect(shape(build(WITH_DRAFT, STATUSES, { status: ['draft', 'hiddenByCategory'] }))).toEqual([2, 3]);
  });

  it('matches the type, the type of the category and the text of a name or the external id', () => {
    const categories = [category(1), category(2, { category_type: 'info' })];
    const questions = [
      question(1, 1, { type: 'number' }),
      question(2, 1, { name: { en: 'Taxes', fi: 'Verot' } }),
      question(3, 2, { external_id: 'Q-TAX' })
    ];
    expect(shape(build(categories, questions, { type: ['number', 'date'] }))).toEqual([1]);
    expect(shape(build(categories, questions, { categoryType: ['info'] }))).toEqual([3]);
    expect(shape(build(categories, questions, { q: 'tax' }))).toEqual([2, 3]);
    expect(shape(build(categories, questions, { q: 'vero' }))).toEqual([2]);
  });

  it('finds a name whatever its case and diacritics', () => {
    const questions = [question(1, 1, { name: { en: 'Åland' } }), question(2, 1, { name: { en: 'Island' } })];
    expect(shape(build([category(1)], questions, { q: ' aLand' }))).toEqual([1]);
    expect(shape(build([category(1)], questions, { q: 'ÅLAND' }))).toEqual([1]);
  });

  it('matches an election, a constituency or an entity type when both scopes admit one of the chosen', () => {
    const questions = [
      question(1, 1),
      question(2, 1, { election_ids: [E1], constituency_ids: [K2] }),
      question(3, 1, { election_ids: [E2], entity_type: ['organization'] }),
      question(4, 2)
    ];
    const categories = [category(1, { election_ids: [] }), category(2, { election_ids: [E2] })];
    expect(shape(build(categories, questions, { election: [E1] }))).toEqual([1, 2]);
    expect(shape(build(categories, questions, { election: [E1, E2] }))).toEqual([1, 2, 3, 4]);
    expect(shape(build(categories, questions, { constituency: [K1] }))).toEqual([1, 3, 4]);
    expect(shape(build(categories, questions, { entityType: ['candidate'] }))).toEqual([1, 2, 4]);
  });

  it('lists a question whose scope contradicts its category, but matches it under no scope filter', () => {
    const categories = [category(1, { entity_type: ['organization'] })];
    const questions = [question(1, 1), question(2, 1, { entity_type: ['candidate'] })];
    expect(shape(build(categories, questions))).toEqual([1, 2]);
    expect(shape(build(categories, questions, { election: [E1] }))).toEqual([1]);
  });

  it('sorts by each column in both directions', () => {
    const questions = [
      question(1, 1, { name: { en: 'b' }, type: 'text' }),
      question(2, 1, { name: { en: 'a10' }, type: 'number', draft: true }),
      question(3, 1, { name: { en: 'a9' }, type: 'date' })
    ];
    const counts = { [qId(1)]: { candidates: 1, organizations: 5 }, [qId(2)]: { candidates: 3, organizations: 0 } };
    function sorted(
      column: NonNullable<QuestionListQuery['sort']>['column'],
      direction = 'ascending' as 'ascending' | 'descending'
    ) {
      return shape(build([category(1)], questions, { sort: { column, direction } }, counts));
    }
    expect(sorted('name')).toEqual([3, 2, 1]);
    expect(sorted('name', 'descending')).toEqual([1, 2, 3]);
    expect(sorted('type')).toEqual([3, 2, 1]);
    expect(sorted('candidates', 'descending')).toEqual([2, 1, 3]);
    expect(sorted('organizations')).toEqual([2, 3, 1]);
    expect(sorted('status')).toEqual([1, 3, 2]);
  });
});

describe('effectiveScope', () => {
  it('is what the limits of the question and its category share', () => {
    function scope(own: Array<string> | null, shared: Array<string> | null) {
      return effectiveScope(
        { question: question(1, 1, { election_ids: own }), category: category(1, { election_ids: shared }) },
        'election_ids'
      );
    }
    expect(scope(null, [])).toBeUndefined();
    expect(scope([E1], null)).toEqual([E1]);
    expect(scope(null, [E2])).toEqual([E2]);
    expect(scope([E1, E2], [E2])).toEqual([E2]);
    expect(scope([E1], [E2])).toEqual([]);
  });
});

describe('contradictedBy', () => {
  it('is the questions that share nothing with the category in some dimension', () => {
    const questions = [
      question(1, 1),
      question(2, 1, { election_ids: [E1] }),
      question(3, 1, { election_ids: [E1, E2], constituency_ids: [K1] }),
      question(4, 1, { election_ids: [E2], entity_type: ['candidate'] })
    ];
    function contradicted(overrides: Partial<AdminQuestionCategoryRow>): Array<string> {
      return contradictedBy(questions, category(2, overrides)).map(({ id }) => id);
    }
    expect(contradicted({})).toEqual([]);
    expect(contradicted({ election_ids: [E2] })).toEqual([qId(2)]);
    expect(contradicted({ constituency_ids: [K2] })).toEqual([qId(3)]);
    expect(contradicted({ election_ids: [E2], entity_type: ['organization'] })).toEqual([qId(2), qId(4)]);
  });
});
