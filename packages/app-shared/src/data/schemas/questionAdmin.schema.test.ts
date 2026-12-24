import { describe, expect, it } from 'vitest';
import {
  ADMIN_QUESTION_CATEGORY_COLUMNS,
  ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS,
  ADMIN_QUESTION_COLUMNS,
  ADMIN_QUESTION_EDITOR_COLUMNS,
  ADMIN_QUESTION_INTERCHANGE_COLUMNS,
  AdminChoiceSchema,
  AdminQuestionCategoryInterchangeRowSchema,
  AdminQuestionCategoryRowSchema,
  AdminQuestionEditorRowSchema,
  AdminQuestionInterchangeRowSchema,
  AdminQuestionRowSchema,
  MAX_REORDER_CATEGORIES,
  MAX_REORDER_QUESTIONS,
  QuestionAnswerCountsSchema,
  QuestionAnswersFitSchema,
  QuestionImportResultSchema,
  QuestionReorderPayloadSchema
} from './questionAdmin.schema';

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const ELECTION_ID = '33333333-3333-4333-8333-333333333333';
const CONSTITUENCY_ID = '44444444-4444-4444-8444-444444444444';
const VERSION = '2026-12-13T10:00:00.123456+00:00';

const CATEGORY_ROW = {
  id: CATEGORY_ID,
  external_id: 'category-0a1b2c3d4e',
  name: { en: 'Economy', fi: 'Talous' },
  short_name: { en: 'Econ' },
  info: null,
  category_type: 'opinion',
  election_ids: [ELECTION_ID],
  constituency_ids: null,
  entity_type: ['candidate'],
  sort_order: 2,
  draft: false,
  updated_at: VERSION
};

const QUESTION_ROW = {
  id: QUESTION_ID,
  external_id: null,
  name: { en: 'Taxes should rise' },
  short_name: null,
  info: { en: 'About taxes' },
  category_id: CATEGORY_ID,
  type: 'singleChoiceOrdinal',
  choices: [
    { id: 'a', label: { en: 'Disagree' }, normalizableValue: 1 },
    { id: 'b', label: { en: 'Agree' }, normalizableValue: 5 }
  ],
  election_ids: null,
  constituency_ids: [CONSTITUENCY_ID],
  entity_type: null,
  sort_order: null,
  draft: true,
  updated_at: VERSION
};

describe('AdminQuestionCategoryRowSchema', () => {
  it('parses a row with every column and keeps the version byte-identical', () => {
    const parsed = AdminQuestionCategoryRowSchema.parse(CATEGORY_ROW);
    expect(parsed).toEqual(CATEGORY_ROW);
    expect(parsed.updated_at).toBe(VERSION);
  });

  it('refuses an unknown key', () => {
    expect(AdminQuestionCategoryRowSchema.safeParse({ ...CATEGORY_ROW, color: null }).success).toBe(false);
  });

  it('refuses a category type outside the enum', () => {
    expect(AdminQuestionCategoryRowSchema.safeParse({ ...CATEGORY_ROW, category_type: 'default' }).success).toBe(false);
  });

  it.each([1.5, -0.25, 1e-7, 3, null])('accepts the sort order %s', (sortOrder) => {
    expect(AdminQuestionCategoryRowSchema.safeParse({ ...CATEGORY_ROW, sort_order: sortOrder }).success).toBe(true);
  });

  it.each([NaN, Infinity, -Infinity])('refuses the sort order %s', (sortOrder) => {
    expect(AdminQuestionCategoryRowSchema.safeParse({ ...CATEGORY_ROW, sort_order: sortOrder }).success).toBe(false);
  });

  it('refuses an empty version', () => {
    expect(AdminQuestionCategoryRowSchema.safeParse({ ...CATEGORY_ROW, updated_at: '' }).success).toBe(false);
  });

  it('selects exactly the columns it parses', () => {
    expect(ADMIN_QUESTION_CATEGORY_COLUMNS.split(',').sort()).toEqual(Object.keys(CATEGORY_ROW).sort());
  });
});

describe('AdminQuestionRowSchema', () => {
  it('parses a row with localized choice labels', () => {
    expect(AdminQuestionRowSchema.parse(QUESTION_ROW)).toEqual(QUESTION_ROW);
  });

  it('parses a row with plain-string choice labels', () => {
    const row = {
      ...QUESTION_ROW,
      choices: [
        { id: 'a', label: 'No' },
        { id: 'b', label: 'Yes' }
      ]
    };
    expect(AdminQuestionRowSchema.parse(row)).toEqual(row);
  });

  it('keeps a choice key it does not name', () => {
    const row = { ...QUESTION_ROW, choices: [{ id: '1', label: 'No', color: 'red' }] };
    expect(AdminQuestionRowSchema.parse(row).choices).toEqual([{ id: '1', label: 'No', color: 'red' }]);
  });

  it('parses a row without choices', () => {
    expect(AdminQuestionRowSchema.safeParse({ ...QUESTION_ROW, type: 'text', choices: null }).success).toBe(true);
  });

  it('refuses a type outside the ten', () => {
    expect(AdminQuestionRowSchema.safeParse({ ...QUESTION_ROW, type: 'likert' }).success).toBe(false);
  });

  it('refuses a category type key', () => {
    expect(AdminQuestionRowSchema.safeParse({ ...QUESTION_ROW, category_type: 'opinion' }).success).toBe(false);
  });

  it.each([1.5, -0.25, 1e-7, 3, null])('accepts the sort order %s', (sortOrder) => {
    expect(AdminQuestionRowSchema.safeParse({ ...QUESTION_ROW, sort_order: sortOrder }).success).toBe(true);
  });

  it.each([NaN, Infinity, -Infinity])('refuses the sort order %s', (sortOrder) => {
    expect(AdminQuestionRowSchema.safeParse({ ...QUESTION_ROW, sort_order: sortOrder }).success).toBe(false);
  });

  it('selects exactly the columns it parses', () => {
    expect(ADMIN_QUESTION_COLUMNS.split(',').sort()).toEqual(Object.keys(QUESTION_ROW).sort());
  });
});

describe('AdminChoiceSchema', () => {
  it('parses a string id and keeps an unknown key', () => {
    const choice = { id: '3', label: { en: 'Maybe' }, color: 'blue' };
    expect(AdminChoiceSchema.parse(choice)).toEqual(choice);
  });
});

describe('AdminQuestionEditorRowSchema', () => {
  const EDITOR_ROW = {
    ...QUESTION_ROW,
    custom_data: { allowOpen: false, infoSections: { en: [{ title: 'Background', content: 'Text' }] } },
    allow_open: true,
    required: null
  };

  it('parses a row with custom data, allow_open and required', () => {
    expect(AdminQuestionEditorRowSchema.parse(EDITOR_ROW)).toEqual(EDITOR_ROW);
  });

  it('parses a row with null custom data and a fractional sort order', () => {
    expect(AdminQuestionEditorRowSchema.safeParse({ ...EDITOR_ROW, custom_data: null, sort_order: 0.5 }).success).toBe(
      true
    );
  });

  it('refuses an unknown key', () => {
    expect(AdminQuestionEditorRowSchema.safeParse({ ...EDITOR_ROW, color: null }).success).toBe(false);
  });

  it('refuses custom data that is not an object', () => {
    expect(AdminQuestionEditorRowSchema.safeParse({ ...EDITOR_ROW, custom_data: [1, 2] }).success).toBe(false);
  });

  it('selects the list columns plus the three editor columns', () => {
    expect(ADMIN_QUESTION_EDITOR_COLUMNS).toBe(`${ADMIN_QUESTION_COLUMNS},custom_data,allow_open,required`);
    expect(ADMIN_QUESTION_EDITOR_COLUMNS.split(',').sort()).toEqual(Object.keys(EDITOR_ROW).sort());
  });
});

describe('QuestionAnswerCountsSchema', () => {
  it('accepts an empty array and whole counts', () => {
    expect(QuestionAnswerCountsSchema.safeParse([]).success).toBe(true);
    expect(
      QuestionAnswerCountsSchema.safeParse([{ question_id: QUESTION_ID, candidate_count: 3, organization_count: 0 }])
        .success
    ).toBe(true);
  });

  it('refuses a negative or fractional count', () => {
    expect(
      QuestionAnswerCountsSchema.safeParse([{ question_id: QUESTION_ID, candidate_count: -1, organization_count: 0 }])
        .success
    ).toBe(false);
    expect(
      QuestionAnswerCountsSchema.safeParse([{ question_id: QUESTION_ID, candidate_count: 0, organization_count: 0.5 }])
        .success
    ).toBe(false);
  });
});

describe('QuestionReorderPayloadSchema', () => {
  const valid = [
    { category_id: CATEGORY_ID, question_ids: [QUESTION_ID] },
    { category_id: ELECTION_ID, question_ids: [] }
  ];

  it('parses a valid two-category payload', () => {
    expect(QuestionReorderPayloadSchema.parse(valid)).toEqual(valid);
  });

  it('refuses an empty payload', () => {
    expect(QuestionReorderPayloadSchema.safeParse([]).success).toBe(false);
  });

  it('refuses a non-uuid id', () => {
    expect(QuestionReorderPayloadSchema.safeParse([{ category_id: 'x', question_ids: [] }]).success).toBe(false);
    expect(QuestionReorderPayloadSchema.safeParse([{ category_id: CATEGORY_ID, question_ids: ['nope'] }]).success).toBe(
      false
    );
  });

  it('refuses an extra key', () => {
    expect(
      QuestionReorderPayloadSchema.safeParse([{ category_id: CATEGORY_ID, question_ids: [], sort_order: 1 }]).success
    ).toBe(false);
  });

  it('accepts arrays at the bounds and refuses arrays one longer', () => {
    function categories(length: number) {
      return Array.from({ length }, () => ({ category_id: CATEGORY_ID, question_ids: [] }));
    }
    function questions(length: number) {
      return [{ category_id: CATEGORY_ID, question_ids: Array.from({ length }, () => QUESTION_ID) }];
    }
    expect(QuestionReorderPayloadSchema.safeParse(categories(MAX_REORDER_CATEGORIES)).success).toBe(true);
    expect(QuestionReorderPayloadSchema.safeParse(categories(MAX_REORDER_CATEGORIES + 1)).success).toBe(false);
    expect(QuestionReorderPayloadSchema.safeParse(questions(MAX_REORDER_QUESTIONS)).success).toBe(true);
    expect(QuestionReorderPayloadSchema.safeParse(questions(MAX_REORDER_QUESTIONS + 1)).success).toBe(false);
  });
});

describe('the interchange read rows', () => {
  /** A version with microseconds, which a pass through `Date` would truncate. */
  const MICRO_VERSION = '2026-12-15T10:00:00.123456+00:00';

  const CATEGORY_INTERCHANGE_ROW = {
    ...CATEGORY_ROW,
    updated_at: MICRO_VERSION,
    color: { normal: '#aabbcc' },
    image: null,
    subtype: null,
    custom_data: { jobs: 1 },
    election_rounds: null
  };

  const QUESTION_INTERCHANGE_ROW = {
    ...QUESTION_ROW,
    updated_at: MICRO_VERSION,
    custom_data: null,
    allow_open: null,
    required: true,
    color: null,
    image: { path: 'p/q.png' },
    subtype: 'x',
    settings: null,
    election_rounds: [1]
  };

  it('parses a category row and keeps a microsecond version byte-identical', () => {
    const parsed = AdminQuestionCategoryInterchangeRowSchema.parse(CATEGORY_INTERCHANGE_ROW);
    expect(parsed).toEqual(CATEGORY_INTERCHANGE_ROW);
    expect(parsed.updated_at).toBe(MICRO_VERSION);
  });

  it('parses a question row and keeps a microsecond version byte-identical', () => {
    const parsed = AdminQuestionInterchangeRowSchema.parse(QUESTION_INTERCHANGE_ROW);
    expect(parsed).toEqual(QUESTION_INTERCHANGE_ROW);
    expect(parsed.updated_at).toBe(MICRO_VERSION);
  });

  it.each([
    ['category', AdminQuestionCategoryInterchangeRowSchema, CATEGORY_INTERCHANGE_ROW],
    ['question', AdminQuestionInterchangeRowSchema, QUESTION_INTERCHANGE_ROW]
  ] as const)('refuses a %s row with an extra or a missing column', (_kind, schema, row) => {
    expect(schema.safeParse({ ...row, created_at: MICRO_VERSION }).success).toBe(false);
    const { election_rounds: _left, ...missing } = row;
    expect(schema.safeParse(missing).success).toBe(false);
  });

  it('selects exactly the columns each parses', () => {
    expect(ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS.split(',').sort()).toEqual(
      Object.keys(CATEGORY_INTERCHANGE_ROW).sort()
    );
    expect(ADMIN_QUESTION_INTERCHANGE_COLUMNS.split(',').sort()).toEqual(Object.keys(QUESTION_INTERCHANGE_ROW).sort());
  });
});

describe('QuestionAnswersFitSchema', () => {
  it('parses verdict rows and refuses an extra key or a non-boolean verdict', () => {
    expect(QuestionAnswersFitSchema.safeParse([{ external_id: 'q', fits: false }]).success).toBe(true);
    expect(QuestionAnswersFitSchema.safeParse([{ external_id: 'q', fits: false, reason: 'x' }]).success).toBe(false);
    expect(QuestionAnswersFitSchema.safeParse([{ external_id: 'q', fits: 'no' }]).success).toBe(false);
  });
});

describe('QuestionImportResultSchema', () => {
  it('parses the counts of both collections, either of them absent', () => {
    const counts = { question_categories: { created: 1, updated: 0 }, questions: { created: 2, updated: 3 } };
    expect(QuestionImportResultSchema.parse(counts)).toEqual(counts);
    expect(QuestionImportResultSchema.safeParse({ questions: { created: 0, updated: 1 } }).success).toBe(true);
  });

  it('refuses an unknown collection, an unknown count key or a negative count', () => {
    expect(QuestionImportResultSchema.safeParse({ elections: { created: 1, updated: 0 } }).success).toBe(false);
    expect(QuestionImportResultSchema.safeParse({ questions: { created: 1, updated: 0, deleted: 0 } }).success).toBe(
      false
    );
    expect(QuestionImportResultSchema.safeParse({ questions: { created: -1, updated: 0 } }).success).toBe(false);
  });
});
