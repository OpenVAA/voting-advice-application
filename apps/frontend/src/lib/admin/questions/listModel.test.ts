import { describe, expect, it } from 'vitest';
import { buildQuestionList, effectiveStatus, groupQuestionsByCategory } from './listModel';
import { EMPTY_QUESTION_LIST_QUERY } from './listQuery';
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
  filters: Partial<QuestionListQuery> = {}
) {
  return buildQuestionList({ categories, questions, query: { ...EMPTY_QUESTION_LIST_QUERY, ...filters } });
}

/** The question ids of each section, in order. */
function shape(list: ReturnType<typeof buildQuestionList>): Array<Array<string>> {
  return list.sections.map(({ questions }) => questions.map(({ id }) => id));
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
  it('orders categories and questions by sort order, nulls last, then id', () => {
    const list = build(
      [category(3, { sort_order: null }), category(2, { sort_order: 5 }), category(1, { sort_order: 5 })],
      [question(4, 1, { sort_order: null }), question(3, 1, { sort_order: 1 }), question(2, 1, { sort_order: null })]
    );
    expect(list.sections.map(({ category }) => category.id)).toEqual([catId(1), catId(2), catId(3)]);
    expect(shape(list)[0]).toEqual([qId(3), qId(2), qId(4)]);
  });

  it('counts the totals without filters', () => {
    const list = build([category(1), category(2)], [question(1, 1), question(2, 1), question(3, 2)]);
    expect(list).toMatchObject({ total: 3, shown: 3, categoryCount: 2 });
    expect(list.sections.map(({ questionCount }) => questionCount)).toEqual([2, 1]);
  });

  it('shows an empty category without filters', () => {
    expect(shape(build([category(1)], []))).toEqual([[]]);
  });

  it('matches status visible only for visible questions', () => {
    const list = build(
      [category(1), category(2, { draft: true })],
      [question(1, 1), question(2, 1, { draft: true }), question(3, 2)],
      { status: 'visible' }
    );
    expect(shape(list)).toEqual([[qId(1)]]);
    expect(list).toMatchObject({ total: 3, shown: 1, categoryCount: 2 });
  });

  it('matches status hidden for drafts and questions hidden by their category', () => {
    const list = build(
      [category(1), category(2, { draft: true })],
      [question(1, 1), question(2, 1, { draft: true }), question(3, 2)],
      { status: 'hidden' }
    );
    expect(shape(list)).toEqual([[qId(2)], [qId(3)]]);
  });

  it('matches status draft only for questions whose own flag is set', () => {
    const list = build(
      [category(1), category(2, { draft: true })],
      [question(1, 1), question(2, 1, { draft: true }), question(3, 2), question(4, 2, { draft: true })],
      { status: 'draft' }
    );
    expect(shape(list)).toEqual([[qId(2)], [qId(4)]]);
  });

  it('matches an election when both scopes admit it', () => {
    const list = build(
      [category(1), category(2, { election_ids: [E2] })],
      [question(1, 1), question(2, 1, { election_ids: [E1] }), question(3, 1, { election_ids: [E2] }), question(4, 2)],
      { election: E1 }
    );
    expect(shape(list)).toEqual([[qId(1), qId(2)]]);
  });

  it('treats an empty election list as all', () => {
    const list = build([category(1, { election_ids: [] })], [question(1, 1, { election_ids: [] })], {
      election: E1
    });
    expect(shape(list)).toEqual([[qId(1)]]);
  });

  it('matches a constituency when both scopes admit it', () => {
    const list = build(
      [category(1, { constituency_ids: [K1] }), category(2, { constituency_ids: [K2] })],
      [question(1, 1), question(2, 1, { constituency_ids: [K2] }), question(3, 2)],
      { constituency: K1 }
    );
    expect(shape(list)).toEqual([[qId(1)]]);
  });

  it('matches an entity type when both scopes admit it', () => {
    const list = build(
      [category(1), category(2, { entity_type: ['organization'] })],
      [question(1, 1, { entity_type: ['candidate'] }), question(2, 1, { entity_type: [] }), question(3, 2)],
      { entityType: 'candidate' }
    );
    expect(shape(list)).toEqual([[qId(1), qId(2)]]);
  });

  it('lists a question whose scope contradicts its category, but matches it under no scope filter', () => {
    const categories = [category(1, { entity_type: ['organization'] })];
    const questions = [question(1, 1), question(2, 1, { entity_type: ['candidate'] })];
    expect(shape(build(categories, questions, {}))).toEqual([[qId(1), qId(2)]]);
    expect(shape(build(categories, questions, { election: E1 }))).toEqual([[qId(1)]]);
  });

  it('filters categories by type', () => {
    const list = build(
      [category(1), category(2, { category_type: 'info' }), category(3, { category_type: 'info' })],
      [question(1, 1), question(2, 2)],
      { categoryType: 'info' }
    );
    expect(list.sections.map(({ category }) => category.id)).toEqual([catId(2), catId(3)]);
    expect(list).toMatchObject({ total: 2, shown: 1, categoryCount: 3 });
  });

  it('omits a category with no matching question under a question-level filter', () => {
    const list = build([category(1), category(2)], [question(1, 1), question(2, 2, { draft: true })], {
      status: 'draft'
    });
    expect(list.sections.map(({ category }) => category.id)).toEqual([catId(2)]);
  });

  it('keeps an empty category under a question-level filter it cannot fail', () => {
    const list = build([category(1), category(2)], [question(1, 1)], { status: 'draft' });
    expect(list.sections.map(({ category }) => category.id)).toEqual([catId(2)]);
  });

  it('hides an empty category only by the category-type filter', () => {
    const list = build([category(1, { category_type: 'info' })], [], { categoryType: 'opinion', status: 'draft' });
    expect(list.sections).toEqual([]);
  });

  it('keeps the unfiltered question count of a section', () => {
    const list = build([category(1)], [question(1, 1), question(2, 1, { draft: true }), question(3, 1)], {
      status: 'draft'
    });
    expect(list.sections[0].questions.map(({ id }) => id)).toEqual([qId(2)]);
    expect(list.sections[0].questionCount).toBe(3);
  });
});
