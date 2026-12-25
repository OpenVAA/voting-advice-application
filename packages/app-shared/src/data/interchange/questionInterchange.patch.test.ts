/**
 * The patch schemas of the question import: every key but `external_id` optional, the clear token accepted only where a value can be cleared and refused with `clear_required` or `clear_not_allowed` elsewhere, the forbidden keys and uuid references the document schemas refuse, and the posted patch with its item cap.
 */

import { describe, expect, it } from 'vitest';
import { issuesFromZod } from './core/errors';
import { IMPORT_MAX_ITEMS } from './core/patch.schema';
import { QUESTION_CATEGORY_COLLECTION, QUESTION_COLLECTION, QUESTION_FORMAT } from './questionInterchange.schema';
import type { z } from 'zod';
import type { InterchangeIssue } from './core/errors';

const TOKEN = '#CLEAR';
const UUID = '0b6f1c1e-6a3d-4a8e-9c1e-2f4b5d6e7f80';

/** The interchange issues of a parse with a schema, empty on success. */
function issues(schema: z.ZodType, input: unknown): Array<InterchangeIssue> {
  const result = schema.safeParse(input, { reportInput: true });
  return result.success ? [] : issuesFromZod(result.error.issues, QUESTION_FORMAT.forbiddenKeys);
}

/** The codes and paths of a question patch's issues. */
function questionIssues(input: Record<string, unknown>): Array<{ code: string; path: ReadonlyArray<string | number> }> {
  return issues(QUESTION_COLLECTION.patchSchema, { external_id: 'q1', ...input }).map(({ code, path }) => ({
    code,
    path
  }));
}

/** The codes and paths of a category patch's issues. */
function categoryIssues(input: Record<string, unknown>): Array<{ code: string; path: ReadonlyArray<string | number> }> {
  return issues(QUESTION_CATEGORY_COLLECTION.patchSchema, { external_id: 'c1', ...input }).map(({ code, path }) => ({
    code,
    path
  }));
}

/** A posted patch with the given numbers of category and question items. */
function patch(categories: number, questions: number): Record<string, unknown> {
  function source(position: number) {
    return { position, columns: {}, empty: [] };
  }
  return {
    format_version: 1,
    question_categories: Array.from({ length: categories }, (_, i) => ({
      item: { external_id: `c${i}` },
      source: source(i),
      paths: []
    })),
    questions: Array.from({ length: questions }, (_, i) => ({
      item: { external_id: `q${i}` },
      source: source(i),
      paths: []
    })),
    notices: []
  };
}

describe('QUESTION_COLLECTION.patchSchema', () => {
  it('accepts a patch naming one locale of the name', () => {
    expect(QUESTION_COLLECTION.patchSchema.safeParse({ external_id: 'q1', name: { sv: 'x' } }).success).toBe(true);
  });

  it('requires external_id', () => {
    expect(issues(QUESTION_COLLECTION.patchSchema, { name: { sv: 'x' } })).toEqual([
      { code: 'invalid_type', path: ['external_id'], params: { expected: 'string' } }
    ]);
  });

  describe('accepts the clear token where a value can be cleared', () => {
    const cases: Array<[string, unknown]> = [
      ['info', TOKEN],
      ['info', { sv: TOKEN }],
      ['short_name', TOKEN],
      ['short_name', { sv: TOKEN }],
      ['name', { sv: TOKEN }],
      ['color', TOKEN],
      ['subtype', TOKEN],
      ['elections', TOKEN],
      ['constituencies', TOKEN],
      ['election_rounds', TOKEN],
      ['entity_type', TOKEN],
      ['allow_open', TOKEN],
      ['required', TOKEN]
    ];
    it.each(cases)('%s: %j', (key, value) => {
      expect(questionIssues({ [key]: value })).toEqual([]);
    });

    it('in a choice label locale', () => {
      expect(questionIssues({ choices: [{ id: '1', label: { en: TOKEN } }, { id: '2' }] })).toEqual([]);
    });
  });

  it('accepts the clear token as a whole value on exactly the clearable keys', () => {
    const accepting = Object.keys(QUESTION_COLLECTION.objectSchema.shape).filter(
      (key) => questionIssues({ [key]: TOKEN }).length === 0
    );
    expect(accepting.sort()).toEqual([...QUESTION_COLLECTION.clearableKeys].sort());
  });

  describe('refuses the clear token on a value that cannot be empty with clear_required', () => {
    it.each(['name', 'type', 'category', 'external_id', 'draft', 'sort_order'])('%s', (key) => {
      expect(questionIssues({ [key]: TOKEN })).toEqual([{ code: 'clear_required', path: [key] }]);
    });
  });

  describe('refuses the clear token inside structure with clear_not_allowed', () => {
    it('in custom_data, at any depth', () => {
      expect(questionIssues({ custom_data: { a: TOKEN } })).toEqual([
        { code: 'clear_not_allowed', path: ['custom_data', 'a'] }
      ]);
      expect(questionIssues({ custom_data: { a: { b: [TOKEN] } } })).toEqual([
        { code: 'clear_not_allowed', path: ['custom_data', 'a', 'b', 0] }
      ]);
      expect(questionIssues({ custom_data: TOKEN })).toEqual([{ code: 'clear_not_allowed', path: ['custom_data'] }]);
    });

    it('in settings', () => {
      expect(questionIssues({ settings: { min: TOKEN } })).toEqual([
        { code: 'clear_not_allowed', path: ['settings', 'min'] }
      ]);
    });

    it('in a choice id, a normalizableValue, a whole label or the whole choices', () => {
      expect(questionIssues({ choices: [{ id: TOKEN }] })).toEqual([
        { code: 'clear_not_allowed', path: ['choices', 0, 'id'] }
      ]);
      expect(questionIssues({ choices: [{ id: '1', normalizableValue: TOKEN }] })).toEqual([
        { code: 'clear_not_allowed', path: ['choices', 0, 'normalizableValue'] }
      ]);
      expect(questionIssues({ choices: [{ id: '1', label: TOKEN }] })).toEqual([
        { code: 'clear_not_allowed', path: ['choices', 0, 'label'] }
      ]);
      expect(questionIssues({ choices: TOKEN })).toEqual([{ code: 'clear_not_allowed', path: ['choices'] }]);
    });
  });

  it('accepts choices that give their structure only', () => {
    expect(
      questionIssues({
        choices: [
          { id: '1', normalizableValue: 1 },
          { id: '2', normalizableValue: 2 }
        ]
      })
    ).toEqual([]);
  });

  it.each(['project_id', 'id', 'image', 'updated_at'])('refuses %s with forbidden_key', (key) => {
    expect(questionIssues({ [key]: 'x' })).toEqual([{ code: 'forbidden_key', path: [key] }]);
  });

  it('refuses an unknown key with unknown_key', () => {
    expect(questionIssues({ bogus: 1 })).toEqual([{ code: 'unknown_key', path: ['bogus'] }]);
  });

  it('refuses a uuid-shaped category or election reference with uuid_reference', () => {
    expect(questionIssues({ category: UUID })).toEqual([{ code: 'uuid_reference', path: ['category'] }]);
    expect(questionIssues({ elections: ['e1', UUID] })).toEqual([{ code: 'uuid_reference', path: ['elections', 1] }]);
  });

  it('keeps the value codes of the document schema', () => {
    expect(questionIssues({ type: 'bogus' })).toEqual([{ code: 'invalid_value', path: ['type'] }]);
    expect(questionIssues({ name: null })).toEqual([{ code: 'null_value', path: ['name'] }]);
    expect(questionIssues({ external_id: '' })).toEqual([{ code: 'empty_external_id', path: ['external_id'] }]);
    expect(questionIssues({ sort_order: 'x' })).toEqual([{ code: 'invalid_type', path: ['sort_order'] }]);
  });

  it('refuses a __proto__ key at any depth with invalid_value, before it can reach a prototype', () => {
    const input = JSON.parse('{"external_id":"q1","custom_data":{"a":{"__proto__":{"polluted":true}}}}') as unknown;
    expect(issues(QUESTION_COLLECTION.patchSchema, input)).toEqual([
      { code: 'invalid_value', path: ['custom_data', 'a', '__proto__'] }
    ]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('parses into fresh objects', () => {
    const input = { external_id: 'q1', name: { sv: 'x' } };
    const result = QUESTION_COLLECTION.patchSchema.parse(input);
    expect(result).toEqual(input);
    expect(result.name).not.toBe(input.name);
  });
});

describe('QUESTION_CATEGORY_COLLECTION.patchSchema', () => {
  it('accepts a patch naming one locale of the name', () => {
    expect(categoryIssues({ name: { fi: 'x' } })).toEqual([]);
  });

  it.each(['name', 'category_type', 'external_id', 'draft', 'sort_order'])(
    'refuses the clear token on %s with clear_required',
    (key) => {
      expect(categoryIssues({ [key]: TOKEN })).toEqual([{ code: 'clear_required', path: [key] }]);
    }
  );

  it.each(['info', 'short_name', 'color', 'subtype', 'elections', 'constituencies', 'election_rounds', 'entity_type'])(
    'accepts the clear token on %s',
    (key) => {
      expect(categoryIssues({ [key]: TOKEN })).toEqual([]);
    }
  );

  it('refuses the question keys', () => {
    expect(categoryIssues({ type: 'text' })).toEqual([{ code: 'unknown_key', path: ['type'] }]);
  });
});

describe('QUESTION_FORMAT.importSchema', () => {
  it(`accepts ${IMPORT_MAX_ITEMS} items and refuses one more with out_of_range`, () => {
    expect(issues(QUESTION_FORMAT.importSchema, patch(1, IMPORT_MAX_ITEMS - 1))).toEqual([]);
    expect(issues(QUESTION_FORMAT.importSchema, patch(1, IMPORT_MAX_ITEMS))).toEqual([
      { code: 'out_of_range', path: [], params: { maximum: IMPORT_MAX_ITEMS } }
    ]);
  });

  it('refuses unknown top-level keys', () => {
    expect(issues(QUESTION_FORMAT.importSchema, { ...patch(0, 1), extra: true })).toEqual([
      { code: 'unknown_key', path: ['extra'], params: { key: 'extra' } }
    ]);
  });

  it('validates the items with the patch schemas', () => {
    const posted = patch(0, 1) as { questions: Array<{ item: Record<string, unknown> }> };
    posted.questions[0].item.project_id = UUID;
    expect(issues(QUESTION_FORMAT.importSchema, posted)).toEqual([
      { code: 'forbidden_key', path: ['questions', 0, 'item', 'project_id'], params: { key: 'project_id' } }
    ]);
  });

  it('accepts sources with a row, columns and empty cells, and the notices of a read', () => {
    const posted = patch(0, 1) as { questions: Array<Record<string, unknown>>; notices: Array<unknown> };
    posted.questions[0].source = { row: 2, position: 0, columns: { 'name.sv': 'name.sv' }, empty: ['info.sv'] };
    posted.questions[0].paths = [
      {
        root: 'choices',
        choiceId: '1',
        key: 'label',
        locale: 'en',
        path: ['1', 'label', 'en'],
        value: TOKEN,
        column: 'choices.1.label.en'
      }
    ];
    posted.notices = [
      { code: 'decimalComma', row: 2, column: 'sort_order', params: { value: '2,5', number: 2.5 } },
      { code: 'unservedLocales', params: { languages: ['sv'] } },
      { code: 'scientificId', row: 2, column: 'external_id', params: { external_id: '1.23E+15' } }
    ];
    expect(issues(QUESTION_FORMAT.importSchema, posted)).toEqual([]);
  });

  it('refuses a source row below 1 and a negative position', () => {
    const posted = patch(0, 1) as { questions: Array<Record<string, unknown>> };
    posted.questions[0].source = { row: 0, position: -1, columns: {}, empty: [] };
    expect(issues(QUESTION_FORMAT.importSchema, posted).map(({ code, path }) => ({ code, path }))).toEqual([
      { code: 'out_of_range', path: ['questions', 0, 'source', 'row'] },
      { code: 'out_of_range', path: ['questions', 0, 'source', 'position'] }
    ]);
  });

  it('refuses the clear token in a dotted value outside a choice label, and an unsafe path key', () => {
    const posted = patch(0, 1) as { questions: Array<Record<string, unknown>> };
    posted.questions[0].paths = [
      { root: 'custom_data', path: ['a'], value: TOKEN, column: 'custom_data.a' },
      { root: 'settings', path: ['__proto__', 'x'], value: 1, column: 'settings.__proto__.x' }
    ];
    expect(issues(QUESTION_FORMAT.importSchema, posted).map(({ code, path }) => ({ code, path }))).toEqual([
      { code: 'clear_not_allowed', path: ['questions', 0, 'paths', 0, 'value'] },
      { code: 'invalid_value', path: ['questions', 0, 'paths', 1, 'path', 0] }
    ]);
  });

  it('refuses a choice or settings path on a category item', () => {
    const posted = patch(1, 0) as { question_categories: Array<Record<string, unknown>> };
    posted.question_categories[0].paths = [{ root: 'settings', path: ['min'], value: 1, column: 'settings.min' }];
    expect(issues(QUESTION_FORMAT.importSchema, posted).map(({ code, path }) => ({ code, path }))).toEqual([
      { code: 'cell_not_allowed_for_kind', path: ['question_categories', 0, 'paths', 0, 'root'] }
    ]);
  });
});
