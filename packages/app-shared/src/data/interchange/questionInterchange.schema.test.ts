/**
 * The question interchange schema, version 1, and the mapping of zod issues to interchange codes.
 *
 * Covers the shared fixture (every question type and every category type parses), each per-type preflight rule with the code and path it answers, the forbidden, unknown and null keys, the shape codes of single fields, and `issuesFromZod` for every built-in zod issue code, with no issue carrying a key outside `code`, `path`, `row`, `column` and `params`.
 */

import { readFileSync } from 'node:fs';
import { QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { INTERCHANGE_ERROR_CODES, issuesFromZod } from './core/errors';
import { QUESTION_FORMAT, QUESTION_INTERCHANGE_FORMAT } from './questionInterchange.schema';
import type { z } from 'zod';
import type { InterchangeIssue } from './core/errors';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as Record<string, unknown> & {
  question_categories: Array<Record<string, unknown>>;
  questions: Array<Record<string, unknown>>;
};

const ISSUE_KEYS = new Set(['code', 'path', 'row', 'column', 'params']);

/** The interchange issues of a schema parse, empty on success. */
function schemaIssues(input: unknown): Array<InterchangeIssue> {
  const result = QUESTION_FORMAT.documentSchema.safeParse(input, { reportInput: true });
  return result.success ? [] : issuesFromZod(result.error.issues, QUESTION_FORMAT.forbiddenKeys);
}

/** A document of one category and the given question. */
function docWithQuestion(question: Record<string, unknown>): Record<string, unknown> {
  return {
    format: QUESTION_INTERCHANGE_FORMAT,
    version: 1,
    question_categories: [{ external_id: 'cat' }],
    questions: [{ external_id: 'q', category: 'cat', ...question }]
  };
}

/** A document of the given category and no questions. */
function docWithCategory(category: Record<string, unknown>): Record<string, unknown> {
  return {
    format: QUESTION_INTERCHANGE_FORMAT,
    version: 1,
    question_categories: [{ external_id: 'cat', ...category }],
    questions: []
  };
}

/** Asserts that every issue has only the allowed keys. */
function expectCodedOnly(issues: Array<InterchangeIssue>): void {
  for (const issue of issues) for (const key of Object.keys(issue)) expect(ISSUE_KEYS).toContain(key);
}

const twoChoices = [
  { id: 'a', label: { en: 'A' } },
  { id: 'b', label: { en: 'B' } }
];
const threeChoices = [...twoChoices, { id: 'c', label: { en: 'C' } }];

describe('QuestionInterchangeSchema', () => {
  it('accepts the shared fixture, which holds every question type and every category type', () => {
    expect(schemaIssues(fixture)).toEqual([]);
    expect(new Set(fixture.questions.map(({ type }) => type))).toEqual(new Set(Object.values(QUESTION_TYPE)));
    expect(new Set(fixture.question_categories.map(({ category_type }) => category_type))).toEqual(
      new Set(Object.values(QUESTION_CATEGORY_TYPE))
    );
  });

  describe('per-type preflight', () => {
    const cases: Array<{
      name: string;
      question: Record<string, unknown>;
      code: string;
      path: Array<string | number>;
    }> = [
      {
        name: 'a choice type without choices',
        question: { type: 'singleChoiceCategorical' },
        code: 'choices_required',
        path: ['questions', 0, 'choices']
      },
      {
        name: 'a text question with choices',
        question: { type: 'text', choices: twoChoices },
        code: 'choices_not_allowed',
        path: ['questions', 0, 'choices']
      },
      {
        name: 'a choice question with one choice',
        question: { type: 'singleChoiceCategorical', choices: [{ id: 'a', label: 'A' }] },
        code: 'too_few_choices',
        path: ['questions', 0, 'choices']
      },
      {
        name: "the choice id '1' twice",
        question: {
          type: 'singleChoiceCategorical',
          choices: [
            { id: '1', label: 'A' },
            { id: '2', label: 'B' },
            { id: '1', label: 'C' }
          ]
        },
        code: 'duplicate_choice_id',
        path: ['questions', 0, 'choices', 2, 'id']
      },
      {
        name: "a ranking choice id ' '",
        question: { type: 'preferenceOrder', choices: [{ id: ' ', label: 'A' }, ...twoChoices] },
        code: 'blank_choice_id',
        path: ['questions', 0, 'choices', 0, 'id']
      },
      {
        name: "a categorical choice id ''",
        question: { type: 'singleChoiceCategorical', choices: [{ id: '', label: 'A' }, ...twoChoices] },
        code: 'blank_choice_id',
        path: ['questions', 0, 'choices', 0, 'id']
      },
      {
        name: 'a numeric choice id',
        question: {
          type: 'singleChoiceOrdinal',
          choices: [
            { id: 1, label: 'A', normalizableValue: 1 },
            { id: 'b', label: 'B', normalizableValue: 2 }
          ]
        },
        code: 'invalid_type',
        path: ['questions', 0, 'choices', 0, 'id']
      },
      {
        name: 'a ranking maxSelections above the choice count',
        question: { type: 'preferenceOrder', choices: threeChoices, custom_data: { maxSelections: 4 } },
        code: 'invalid_selection_bounds',
        path: ['questions', 0, 'custom_data', 'maxSelections']
      },
      {
        name: 'a ranking minSelections of 0',
        question: { type: 'preferenceOrder', choices: threeChoices, custom_data: { minSelections: 0 } },
        code: 'invalid_selection_bounds',
        path: ['questions', 0, 'custom_data', 'minSelections']
      },
      {
        name: 'a multiple-choice minSelections above its maxSelections',
        question: {
          type: 'multipleChoiceCategorical',
          choices: threeChoices,
          custom_data: { minSelections: 3, maxSelections: 2 }
        },
        code: 'invalid_selection_bounds',
        path: ['questions', 0, 'custom_data', 'minSelections']
      },
      {
        name: 'a multiple-choice maxSelections of 0',
        question: { type: 'multipleChoiceCategorical', choices: threeChoices, custom_data: { maxSelections: 0 } },
        code: 'invalid_selection_bounds',
        path: ['questions', 0, 'custom_data', 'maxSelections']
      },
      {
        name: 'a multiple-choice minSelections of 1.5',
        question: { type: 'multipleChoiceCategorical', choices: threeChoices, custom_data: { minSelections: 1.5 } },
        code: 'invalid_selection_bounds',
        path: ['questions', 0, 'custom_data', 'minSelections']
      },
      {
        name: "a multiple-choice maxSelections of '2'",
        question: { type: 'multipleChoiceCategorical', choices: threeChoices, custom_data: { maxSelections: '2' } },
        code: 'invalid_selection_bounds',
        path: ['questions', 0, 'custom_data', 'maxSelections']
      },
      {
        name: 'an ordinal choice without a normalizableValue',
        question: {
          type: 'singleChoiceOrdinal',
          choices: [
            { id: '1', label: 'A', normalizableValue: 1 },
            { id: '2', label: 'B' }
          ]
        },
        code: 'missing_normalizable_value',
        path: ['questions', 0, 'choices', 1, 'normalizableValue']
      },
      {
        name: 'an ordinal question whose values are all equal',
        question: {
          type: 'singleChoiceOrdinal',
          choices: [
            { id: '1', label: 'A', normalizableValue: 2 },
            { id: '2', label: 'B', normalizableValue: 2 }
          ]
        },
        code: 'zero_value_range',
        path: ['questions', 0, 'choices']
      },
      {
        name: 'an ordinal question whose values neither rise nor fall throughout',
        question: {
          type: 'singleChoiceOrdinal',
          choices: [
            { id: '1', label: 'A', normalizableValue: 1 },
            { id: '2', label: 'B', normalizableValue: 3 },
            { id: '3', label: 'C', normalizableValue: 2 }
          ]
        },
        code: 'scale_not_monotonic',
        path: ['questions', 0, 'choices']
      },
      {
        name: 'a number question whose min equals its max',
        question: { type: 'number', custom_data: { min: 5, max: 5 } },
        code: 'zero_value_range',
        path: ['questions', 0, 'custom_data', 'max']
      }
    ];

    for (const { name, question, code, path } of cases) {
      it(`answers ${code} for ${name}`, () => {
        const issues = schemaIssues(docWithQuestion(question));
        expect(issues).toEqual([expect.objectContaining({ code, path })]);
        expectCodedOnly(issues);
      });
    }

    it('accepts a multiple-choice maxSelections above the choice count, which the trigger does not cap', () => {
      const doc = docWithQuestion({
        type: 'multipleChoiceCategorical',
        choices: threeChoices,
        custom_data: { minSelections: 0, maxSelections: 9 }
      });
      expect(schemaIssues(doc)).toEqual([]);
    });

    it('accepts null selection bounds, which the trigger reads as absent', () => {
      const doc = docWithQuestion({
        type: 'preferenceOrder',
        choices: threeChoices,
        custom_data: { minSelections: null, maxSelections: null }
      });
      expect(schemaIssues(doc)).toEqual([]);
    });

    it('accepts a number question whose min is above its max', () => {
      expect(schemaIssues(docWithQuestion({ type: 'number', custom_data: { min: 5, max: 1 } }))).toEqual([]);
    });
  });

  describe('keys', () => {
    for (const key of QUESTION_FORMAT.forbiddenKeys) {
      it(`answers forbidden_key for ${key} on a question and on a category`, () => {
        const onQuestion = schemaIssues(docWithQuestion({ type: 'text', [key]: 'x' }));
        expect(onQuestion).toEqual([{ code: 'forbidden_key', path: ['questions', 0, key], params: { key } }]);
        const onCategory = schemaIssues(docWithCategory({ [key]: 'x' }));
        expect(onCategory).toEqual([{ code: 'forbidden_key', path: ['question_categories', 0, key], params: { key } }]);
      });
    }

    it('answers unknown_key for a key the format does not know, on an item and on a choice', () => {
      expect(schemaIssues(docWithQuestion({ type: 'text', bogus: 1 }))).toEqual([
        { code: 'unknown_key', path: ['questions', 0, 'bogus'], params: { key: 'bogus' } }
      ]);
      expect(
        schemaIssues(
          docWithQuestion({
            type: 'singleChoiceCategorical',
            choices: [{ id: 'a', label: 'A', bogus: 1 }, twoChoices[1]]
          })
        )
      ).toEqual([{ code: 'unknown_key', path: ['questions', 0, 'choices', 0, 'bogus'], params: { key: 'bogus' } }]);
    });

    it('answers null_value for null as the value of an item, choice or colour key', () => {
      expect(schemaIssues(docWithQuestion({ type: 'text', name: null }))).toEqual([
        { code: 'null_value', path: ['questions', 0, 'name'] }
      ]);
      expect(
        schemaIssues(
          docWithQuestion({ type: 'singleChoiceCategorical', choices: [{ id: null, label: 'A' }, twoChoices[1]] })
        )
      ).toEqual([{ code: 'null_value', path: ['questions', 0, 'choices', 0, 'id'] }]);
      expect(schemaIssues(docWithCategory({ color: { normal: '#000', dark: null } }))).toEqual([
        { code: 'null_value', path: ['question_categories', 0, 'color', 'dark'] }
      ]);
    });

    it('carries null inside custom_data and settings as content', () => {
      expect(schemaIssues(docWithQuestion({ type: 'text', custom_data: { a: null }, settings: { b: null } }))).toEqual(
        []
      );
    });
  });

  describe('single fields', () => {
    it('answers invalid_value for an unknown question type', () => {
      expect(schemaIssues(docWithQuestion({ type: 'essay' }))).toEqual([
        expect.objectContaining({ code: 'invalid_value', path: ['questions', 0, 'type'] })
      ]);
    });

    it('accepts a fractional sort_order on a category and a question', () => {
      const document = docWithQuestion({ type: 'text', sort_order: 1e-7 }) as {
        question_categories: Array<Record<string, unknown>>;
      };
      document.question_categories[0].sort_order = 0.5;
      expect(schemaIssues(document)).toEqual([]);
    });

    it('accepts a whole and a negative sort_order', () => {
      expect(schemaIssues(docWithQuestion({ type: 'text', sort_order: 3 }))).toEqual([]);
      expect(schemaIssues(docWithCategory({ sort_order: -1.25 }))).toEqual([]);
    });

    for (const value of [NaN, Infinity, -Infinity, '1']) {
      it(`refuses a sort_order of ${String(value)}`, () => {
        const issues = schemaIssues(docWithQuestion({ type: 'text', sort_order: value }));
        expect(issues).toHaveLength(1);
        expect(issues[0].code).toBe('invalid_type');
        expect(issues[0].path).toEqual(['questions', 0, 'sort_order']);
      });
    }

    it('refuses an election round of 1.5', () => {
      const issues = schemaIssues(docWithCategory({ election_rounds: [1.5] }));
      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0].path.slice(0, 3)).toEqual(['question_categories', 0, 'election_rounds']);
    });

    it("answers empty_external_id for an external_id ''", () => {
      expect(schemaIssues(docWithCategory({ external_id: '' }))).toEqual([
        { code: 'empty_external_id', path: ['question_categories', 0, 'external_id'] }
      ]);
    });

    it('answers uuid_reference for a uuid-shaped reference, in any letter case', () => {
      const uuid = '6F1C2B9E-1C2D-4E5F-8A9B-0C1D2E3F4A5B';
      expect(schemaIssues(docWithCategory({ elections: ['el', uuid] }))).toEqual([
        { code: 'uuid_reference', path: ['question_categories', 0, 'elections', 1] }
      ]);
      expect(schemaIssues(docWithQuestion({ type: 'text', category: uuid.toLowerCase() }))).toEqual([
        { code: 'uuid_reference', path: ['questions', 0, 'category'] }
      ]);
    });

    it('requires both collections of the document', () => {
      const doc = docWithCategory({});
      delete doc.questions;
      expect(schemaIssues(doc)).toEqual([expect.objectContaining({ code: 'invalid_type', path: ['questions'] })]);
    });
  });
});

describe('issuesFromZod', () => {
  const base = { path: ['questions', 0, 'x'], message: 'English text' };
  const cases: Array<{ issue: z.core.$ZodIssue; expected: Array<InterchangeIssue> }> = [
    {
      issue: { ...base, code: 'invalid_type', expected: 'string' },
      expected: [{ code: 'invalid_type', path: base.path, params: { expected: 'string' } }]
    },
    {
      issue: { ...base, code: 'invalid_type', expected: 'string', input: null },
      expected: [{ code: 'null_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'too_big', origin: 'number', maximum: 3 },
      expected: [{ code: 'out_of_range', path: base.path, params: { maximum: 3 } }]
    },
    {
      issue: { ...base, code: 'too_small', origin: 'array', minimum: 1 },
      expected: [{ code: 'out_of_range', path: base.path, params: { minimum: 1 } }]
    },
    {
      issue: { ...base, code: 'invalid_format', format: 'email' },
      expected: [{ code: 'invalid_format', path: base.path, params: { format: 'email' } }]
    },
    {
      issue: { ...base, code: 'not_multiple_of', divisor: 2 },
      expected: [{ code: 'out_of_range', path: base.path, params: { divisor: 2 } }]
    },
    {
      issue: { ...base, path: ['questions', 0], code: 'unrecognized_keys', keys: ['id', 'bogus'] },
      expected: [
        { code: 'forbidden_key', path: ['questions', 0, 'id'], params: { key: 'id' } },
        { code: 'unknown_key', path: ['questions', 0, 'bogus'], params: { key: 'bogus' } }
      ]
    },
    {
      issue: { ...base, code: 'invalid_union', errors: [], inclusive: false, matches: [0, 1] },
      expected: [{ code: 'invalid_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'invalid_union', errors: [[]], input: null },
      expected: [{ code: 'null_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'invalid_key', origin: 'record', issues: [] },
      expected: [{ code: 'invalid_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'invalid_element', origin: 'set', key: 1, issues: [] },
      expected: [{ code: 'invalid_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'invalid_value', values: ['a', 'b'] },
      expected: [{ code: 'invalid_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'custom', params: { code: 'too_few_choices', count: 1, ignored: { a: 1 } } },
      expected: [{ code: 'too_few_choices', path: base.path, params: { count: 1 } }]
    },
    {
      issue: { ...base, code: 'custom', params: { code: 'not a code' } },
      expected: [{ code: 'invalid_value', path: base.path }]
    },
    {
      issue: { ...base, code: 'custom' },
      expected: [{ code: 'invalid_value', path: base.path }]
    }
  ];

  for (const { issue, expected } of cases) {
    it(`maps ${issue.code}${'input' in issue ? ' with a null input' : ''}${issue.code === 'custom' ? ` (${JSON.stringify(issue.params ?? {})})` : ''}`, () => {
      const issues = issuesFromZod([issue], QUESTION_FORMAT.forbiddenKeys);
      expect(issues).toEqual(expected);
      expectCodedOnly(issues);
      for (const { code } of issues) expect(INTERCHANGE_ERROR_CODES).toContain(code);
    });
  }

  it('turns a symbol in a path into its description string', () => {
    const issues = issuesFromZod([{ ...base, path: ['a', Symbol('s')], code: 'custom' }], []);
    expect(issues[0].path).toEqual(['a', 'Symbol(s)']);
  });
});
