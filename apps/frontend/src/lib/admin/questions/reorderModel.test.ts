import { QuestionReorderPayloadSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { arrangementOf, categoryMoves, moveCategory, placeQuestions, toReorderPayload } from './reorderModel';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Arrangement } from './reorderModel';

const VERSION = '2026-12-13T10:00:00.123456+00:00';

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

/** A published Likert question of category `c`, with the given overrides. */
function question(n: number, c: number, overrides: Partial<AdminQuestionRow> = {}): AdminQuestionRow {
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
    category_id: catId(c),
    type: 'singleChoiceOrdinal',
    choices: null,
    ...overrides
  };
}

/** Freeze an arrangement and everything in it. */
function deepFreeze(a: Arrangement): Arrangement {
  for (const c of a.categories) {
    Object.freeze(c.questionIds);
    Object.freeze(c);
  }
  Object.freeze(a.categories);
  return Object.freeze(a);
}

/** Three categories: 1 with questions 1–3, 2 with question 4, 3 with none. */
function stored(): Arrangement {
  return deepFreeze(
    arrangementOf(
      [category(3), category(1), category(2)],
      [question(3, 1), question(4, 2), question(1, 1), question(2, 1)]
    )
  );
}

describe('arrangementOf', () => {
  it('orders categories and their questions by sort order, nulls last, then id', () => {
    const a = arrangementOf(
      [category(2), category(1, { sort_order: null }), category(3, { sort_order: 0 })],
      [question(2, 2, { sort_order: null }), question(1, 2), question(3, 2, { sort_order: 1 })]
    );
    expect(a.categories.map((c) => c.id)).toEqual([catId(3), catId(2), catId(1)]);
    expect(a.categories[1].questionIds).toEqual([qId(1), qId(3), qId(2)]);
  });

  it('gives a category with no questions an empty list', () => {
    expect(stored().categories[2]).toEqual({ id: catId(3), questionIds: [] });
  });
});

describe('moveCategory', () => {
  it('moves the second category first', () => {
    const a = stored();
    const moved = moveCategory(a, catId(2), 0);
    expect(moved?.categories.map((c) => c.id)).toEqual([catId(2), catId(1), catId(3)]);
    expect(a.categories.map((c) => c.id)).toEqual([catId(1), catId(2), catId(3)]);
  });

  it('refuses an index past the end, a negative index and a no-op', () => {
    const a = stored();
    expect(moveCategory(a, catId(1), a.categories.length)).toBeNull();
    expect(moveCategory(a, catId(1), -1)).toBeNull();
    expect(moveCategory(a, catId(2), 1)).toBeNull();
  });

  it('refuses an absent category id', () => {
    expect(moveCategory(stored(), catId(9), 0)).toBeNull();
  });

  it('moves a category to an index, carrying its questions', () => {
    const moved = moveCategory(stored(), catId(1), 2);
    expect(moved?.categories).toEqual([
      { id: catId(2), questionIds: [qId(4)] },
      { id: catId(3), questionIds: [] },
      { id: catId(1), questionIds: [qId(1), qId(2), qId(3)] }
    ]);
  });
});

describe('placeQuestions', () => {
  it('moves a question within its category', () => {
    const a = stored();
    expect(placeQuestions(a, [qId(3)], catId(1), 1)?.categories[0].questionIds).toEqual([qId(1), qId(3), qId(2)]);
    expect(placeQuestions(a, [qId(1)], catId(1), 2)?.categories[0].questionIds).toEqual([qId(2), qId(3), qId(1)]);
    expect(a.categories[0].questionIds).toEqual([qId(1), qId(2), qId(3)]);
  });

  it('moves several to a place in another category, in the order they are in', () => {
    const moved = placeQuestions(stored(), [qId(3), qId(1)], catId(2), 0);
    expect(moved?.categories.map(({ questionIds }) => questionIds)).toEqual([[qId(2)], [qId(1), qId(3), qId(4)], []]);
  });

  it('moves to the end when no place is given', () => {
    const moved = placeQuestions(stored(), [qId(1)], catId(2));
    expect(moved?.categories[1].questionIds).toEqual([qId(4), qId(1)]);
  });

  it('refuses an absent question or category, and a move that changes nothing', () => {
    expect(placeQuestions(stored(), [qId(9)], catId(2))).toBeNull();
    expect(placeQuestions(stored(), [qId(1)], catId(9))).toBeNull();
    expect(placeQuestions(stored(), [qId(2)], catId(1), 1)).toBeNull();
    expect(placeQuestions(stored(), [qId(4)], catId(2))).toBeNull();
  });
});

describe('categoryMoves', () => {
  it('names each question in another category than it is stored in, with that category', () => {
    const questions = [question(3, 1), question(4, 2), question(1, 1), question(2, 1)];
    expect(categoryMoves(stored(), questions)).toEqual([]);
    expect(categoryMoves(placeQuestions(stored(), [qId(1), qId(4)], catId(3))!, questions)).toEqual([
      { id: qId(1), from: catId(1) },
      { id: qId(4), from: catId(2) }
    ]);
  });
});

describe('toReorderPayload', () => {
  it('lists every category and every question id once, in arrangement order', () => {
    const a = moveCategory(placeQuestions(stored(), [qId(1)], catId(1), 1)!, catId(2), 0)!;
    const payload = toReorderPayload(a);
    expect(payload).toEqual([
      { category_id: catId(2), question_ids: [qId(4)] },
      { category_id: catId(1), question_ids: [qId(2), qId(1), qId(3)] },
      { category_id: catId(3), question_ids: [] }
    ]);
    const ids = payload.flatMap((c) => c.question_ids);
    expect(new Set(ids).size).toBe(4);
  });

  it('parses with the payload schema', () => {
    const a = stored();
    expect(QuestionReorderPayloadSchema.safeParse(toReorderPayload(a)).success).toBe(true);
  });

  it('shares no array with the arrangement', () => {
    const a = stored();
    const payload = toReorderPayload(a);
    payload[0].question_ids.push('x');
    expect(a.categories[0].questionIds).toHaveLength(3);
  });
});
