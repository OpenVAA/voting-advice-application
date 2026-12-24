/**
 * `parseQuestionInterchange` — the version-first, coded parse of a question interchange document.
 *
 * Covers the shared fixture (accepted unchanged, since it is canonical), the envelope codes that stop the parse with exactly one issue whatever the body holds, duplicate external ids per collection, duplicate references within one list, uuid-shaped references, the locale check against the default and a given locale list, and the canonical form that drops empty translations; every issue of every failing case carries only `code`, `path`, `row`, `column` and `params`.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseQuestionInterchange } from './parseQuestionInterchange';
import type { QuestionInterchangeParseResult } from './parseQuestionInterchange';
import type { InterchangeIssue } from './questionInterchangeErrors';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as Record<string, unknown>;

const ISSUE_KEYS = new Set(['code', 'path', 'row', 'column', 'params']);

/** Every issue of the failing cases, for the key-set check at the end. */
const allIssues: Array<InterchangeIssue> = [];

/** The issues of a parse that must fail. */
function issuesOf(result: QuestionInterchangeParseResult): Array<InterchangeIssue> {
  expect(result.success).toBe(false);
  const issues = result.success ? [] : result.issues;
  allIssues.push(...issues);
  return issues;
}

/** A document of the given categories and questions. */
function doc(
  question_categories: Array<Record<string, unknown>>,
  questions: Array<Record<string, unknown>> = []
): Record<string, unknown> {
  return { format: 'openvaa-questions', version: 1, question_categories, questions };
}

describe('parseQuestionInterchange', () => {
  it('accepts the shared fixture and returns it unchanged, since it is canonical', () => {
    const result = parseQuestionInterchange(fixture);
    expect(result.success === false ? result.issues : result.success).toBe(true);
    if (result.success) expect(result.data).toEqual(fixture);
  });

  describe('envelope', () => {
    for (const input of [null, [], 'x', 1]) {
      it(`answers only not_an_object for ${JSON.stringify(input)}`, () => {
        expect(issuesOf(parseQuestionInterchange(input))).toEqual([{ code: 'not_an_object', path: [] }]);
      });
    }

    it('answers only unsupported_format for another format, whatever the body holds', () => {
      expect(issuesOf(parseQuestionInterchange({ format: 'other', version: 1, questions: 'bad', bogus: 1 }))).toEqual([
        { code: 'unsupported_format', path: ['format'] }
      ]);
    });

    const versions: Array<{ name: string; input: Record<string, unknown>; version: string }> = [
      { name: 'version 2', input: { version: 2 }, version: '2' },
      { name: "version '1'", input: { version: '1' }, version: '1' },
      { name: 'no version', input: {}, version: 'undefined' }
    ];
    for (const { name, input, version } of versions) {
      it(`answers only unsupported_version for ${name}, whatever the body holds`, () => {
        const result = parseQuestionInterchange({ format: 'openvaa-questions', ...input, questions: [{ bogus: 1 }] });
        expect(issuesOf(result)).toEqual([{ code: 'unsupported_version', path: ['version'], params: { version } }]);
      });
    }
  });

  describe('cross-item checks', () => {
    it('answers duplicate_external_id for a category external id given twice', () => {
      const result = parseQuestionInterchange(doc([{ external_id: 'c' }, { external_id: 'd' }, { external_id: 'c' }]));
      expect(issuesOf(result)).toEqual([
        { code: 'duplicate_external_id', path: ['question_categories', 2, 'external_id'], params: { external_id: 'c' } }
      ]);
    });

    it('answers duplicate_external_id for a question external id given twice', () => {
      const question = { external_id: 'q', type: 'text', category: 'c' };
      const result = parseQuestionInterchange(doc([{ external_id: 'c' }], [question, question]));
      expect(issuesOf(result)).toEqual([
        { code: 'duplicate_external_id', path: ['questions', 1, 'external_id'], params: { external_id: 'q' } }
      ]);
    });

    it('accepts a category and a question sharing an external id, which live in different tables', () => {
      const result = parseQuestionInterchange(
        doc([{ external_id: 'x' }], [{ external_id: 'x', type: 'text', category: 'x' }])
      );
      expect(result.success).toBe(true);
    });

    it('answers duplicate_reference for a reference given twice in one list', () => {
      const result = parseQuestionInterchange(doc([{ external_id: 'c', elections: ['a', 'b', 'a'] }]));
      expect(issuesOf(result)).toEqual([
        { code: 'duplicate_reference', path: ['question_categories', 0, 'elections', 2], params: { external_id: 'a' } }
      ]);
    });

    it('answers uuid_reference for a uuid-shaped category reference', () => {
      const result = parseQuestionInterchange(
        doc(
          [{ external_id: 'c' }],
          [{ external_id: 'q', type: 'text', category: '6f1c2b9e-1c2d-4e5f-8a9b-0c1d2e3f4a5b' }]
        )
      );
      expect(issuesOf(result)).toEqual([{ code: 'uuid_reference', path: ['questions', 0, 'category'] }]);
    });
  });

  describe('locales', () => {
    it('answers invalid_locale for a locale outside the supported locales, choice labels included', () => {
      const result = parseQuestionInterchange(
        doc(
          [{ external_id: 'c', name: { xx: 'X' } }],
          [
            {
              external_id: 'q',
              type: 'singleChoiceCategorical',
              category: 'c',
              choices: [
                { id: 'a', label: { yy: 'A' } },
                { id: 'b', label: 'B' }
              ]
            }
          ]
        )
      );
      expect(issuesOf(result)).toEqual([
        { code: 'invalid_locale', path: ['question_categories', 0, 'name', 'xx'], params: { locale: 'xx' } },
        { code: 'invalid_locale', path: ['questions', 0, 'choices', 0, 'label', 'yy'], params: { locale: 'yy' } }
      ]);
    });

    it('answers invalid_locale for a locale outside the supported locales in the localized records of custom_data', () => {
      const result = parseQuestionInterchange(
        doc(
          [{ external_id: 'c' }],
          [
            {
              external_id: 'q',
              type: 'text',
              category: 'c',
              custom_data: {
                infoSections: { en: [], fl: [] },
                terms: { xx: [] },
                arguments: { yy: [] },
                rangeLabels: { top: { en: 'Top', ww: 'T' }, bottom: 'Bottom' },
                other: { zz: 1 }
              }
            }
          ]
        )
      );
      expect(issuesOf(result)).toEqual([
        {
          code: 'invalid_locale',
          path: ['questions', 0, 'custom_data', 'infoSections', 'fl'],
          params: { locale: 'fl' }
        },
        { code: 'invalid_locale', path: ['questions', 0, 'custom_data', 'terms', 'xx'], params: { locale: 'xx' } },
        { code: 'invalid_locale', path: ['questions', 0, 'custom_data', 'arguments', 'yy'], params: { locale: 'yy' } },
        {
          code: 'invalid_locale',
          path: ['questions', 0, 'custom_data', 'rangeLabels', 'top', 'ww'],
          params: { locale: 'ww' }
        }
      ]);
    });

    it('accepts a locale the caller lists', () => {
      const result = parseQuestionInterchange(doc([{ external_id: 'c', name: { xx: 'X' } }]), { locales: ['xx'] });
      expect(result.success).toBe(true);
    });
  });

  describe('canonical form', () => {
    it('drops empty translations and the localized objects they leave empty', () => {
      const result = parseQuestionInterchange(
        doc([{ external_id: 'c', name: { en: 'X', fi: '' }, short_name: { fi: '' } }])
      );
      expect(result.success === false ? result.issues : result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.question_categories[0]).toEqual({ external_id: 'c', name: { en: 'X' } });
      expect(result.data.question_categories[0]).not.toHaveProperty('short_name');
    });

    it('drops empty translations of choice labels, keeping a label that is plain text', () => {
      const result = parseQuestionInterchange(
        doc(
          [{ external_id: 'c' }],
          [
            {
              external_id: 'q',
              type: 'singleChoiceCategorical',
              category: 'c',
              choices: [
                { id: 'a', label: { en: 'A', fi: '' } },
                { id: 'b', label: '' }
              ]
            }
          ]
        )
      );
      expect(result.success).toBe(true);
      if (result.success)
        expect(result.data.questions[0].choices).toEqual([
          { id: 'a', label: { en: 'A' } },
          { id: 'b', label: '' }
        ]);
    });
  });

  it('answers shape issues of the body as codes', () => {
    const result = parseQuestionInterchange(doc([{ external_id: 'c', project_id: 'p', bogus: 1, name: null }]));
    expect(issuesOf(result)).toEqual(
      expect.arrayContaining([
        { code: 'forbidden_key', path: ['question_categories', 0, 'project_id'], params: { key: 'project_id' } },
        { code: 'unknown_key', path: ['question_categories', 0, 'bogus'], params: { key: 'bogus' } },
        { code: 'null_value', path: ['question_categories', 0, 'name'] }
      ])
    );
  });

  it('carries only code, path, row, column and params on every issue of the cases above', () => {
    expect(allIssues.length).toBeGreaterThan(0);
    for (const issue of allIssues) for (const key of Object.keys(issue)) expect(ISSUE_KEYS).toContain(key);
  });
});
