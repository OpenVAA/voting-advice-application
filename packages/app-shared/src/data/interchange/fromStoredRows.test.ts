/**
 * `questionInterchangeFromStoredRows` — stored question and category rows as a question interchange document.
 *
 * Covers the round trip from stored rows built out of the shared fixture (uuids for ids and scopes, with lookup maps) back to a document that `parseQuestionInterchange` accepts and that equals the fixture, stored nulls becoming absent keys, an empty stored scope staying empty, the `image_omitted` notice, and the refusals `unresolved_reference` and `missing_external_id`.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { questionInterchangeFromStoredRows } from './fromStoredRows';
import { parseQuestionInterchange } from './parseQuestionInterchange';
import type { StoredQuestionCategoryRow, StoredQuestionRow } from './fromStoredRows';
import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/allQuestionTypes.v1.json', import.meta.url), 'utf8')
) as QuestionInterchange;

/** A uuid made from a number, distinct per number. */
function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
}

const electionIds = new Map([
  ['fx-el-2027', uuid(901)],
  ['fx-el-2031', uuid(902)]
]);
const constituencyIds = new Map([
  ['fx-co-north', uuid(951)],
  ['fx-co-south', uuid(952)]
]);
const electionExternalIds = new Map([...electionIds].map(([externalId, id]) => [id, externalId]));
const constituencyExternalIds = new Map([...constituencyIds].map(([externalId, id]) => [id, externalId]));

/** The uuids of a list of references. */
function idsOf(references: Array<string> | undefined, ids: Map<string, string>): Array<string> | null {
  return references ? references.map((reference) => ids.get(reference) ?? reference) : null;
}

/** A stored category row holding a fixture category; `draft` is stored as false when the document leaves it out. */
function categoryRow(category: InterchangeCategory, index: number): StoredQuestionCategoryRow {
  return {
    id: uuid(index + 1),
    external_id: category.external_id,
    name: category.name ?? null,
    short_name: category.short_name ?? null,
    info: category.info ?? null,
    color: category.color ?? null,
    image: null,
    sort_order: category.sort_order ?? null,
    subtype: category.subtype ?? null,
    custom_data: category.custom_data ?? null,
    category_type: category.category_type ?? null,
    draft: category.draft ?? false,
    election_ids: idsOf(category.elections, electionIds),
    constituency_ids: idsOf(category.constituencies, constituencyIds),
    election_rounds: category.election_rounds ?? null,
    entity_type: category.entity_type ?? null
  };
}

/** A stored question row holding a fixture question. */
function questionRow(question: InterchangeQuestion, index: number): StoredQuestionRow {
  const categoryIndex = fixture.question_categories.findIndex(({ external_id }) => external_id === question.category);
  return {
    id: uuid(index + 101),
    external_id: question.external_id,
    type: question.type,
    category_id: uuid(categoryIndex + 1),
    name: question.name ?? null,
    short_name: question.short_name ?? null,
    info: question.info ?? null,
    color: question.color ?? null,
    image: null,
    sort_order: question.sort_order ?? null,
    subtype: question.subtype ?? null,
    custom_data: question.custom_data ?? null,
    choices: question.choices ?? null,
    settings: question.settings ?? null,
    allow_open: question.allow_open ?? null,
    required: question.required ?? null,
    draft: question.draft ?? false,
    election_ids: idsOf(question.elections, electionIds),
    constituency_ids: idsOf(question.constituencies, constituencyIds),
    election_rounds: question.election_rounds ?? null,
    entity_type: question.entity_type ?? null
  };
}

/** The input of the mapper for the whole fixture. */
function storedFixture(): {
  categories: Array<StoredQuestionCategoryRow>;
  questions: Array<StoredQuestionRow>;
  electionExternalIds: Map<string, string>;
  constituencyExternalIds: Map<string, string>;
} {
  return {
    categories: fixture.question_categories.map(categoryRow),
    questions: fixture.questions.map(questionRow),
    electionExternalIds,
    constituencyExternalIds
  };
}

/** The fixture as an export writes it: `draft` is stored on every row, so it is given on every item. */
const expected: QuestionInterchange = {
  ...fixture,
  question_categories: fixture.question_categories.map((category) => ({ ...category, draft: category.draft ?? false })),
  questions: fixture.questions.map((question) => ({ ...question, draft: question.draft ?? false }))
};

describe('questionInterchangeFromStoredRows', () => {
  it('maps the stored fixture to a document the parse accepts unchanged and that equals the fixture', () => {
    const result = questionInterchangeFromStoredRows(storedFixture());
    expect(result.success === false ? result.issues : result.success).toBe(true);
    if (!result.success) return;
    expect(result.notices).toEqual([]);
    expect(result.data).toEqual(expected);
    const reparsed = parseQuestionInterchange(result.data);
    expect(reparsed.success === false ? reparsed.issues : reparsed.success).toBe(true);
    if (reparsed.success) expect(reparsed.data).toEqual(result.data);
  });

  it('turns stored nulls into absent keys and keeps an empty stored scope empty', () => {
    const input = storedFixture();
    const result = questionInterchangeFromStoredRows(input);
    if (!result.success) throw new Error('expected success');
    const text = result.data.questions.find(({ external_id }) => external_id === 'fx-q-text');
    expect(text).not.toHaveProperty('choices');
    expect(text).not.toHaveProperty('elections');
    expect(text).not.toHaveProperty('allow_open');
    const other = result.data.question_categories.find(({ external_id }) => external_id === 'fx-cat-other');
    expect(other?.constituencies).toEqual([]);
  });

  it('omits a stored image and reports it as an image_omitted notice', () => {
    const input = storedFixture();
    input.questions[3] = { ...input.questions[3], image: { path: `${uuid(1)}/questions/${uuid(104)}/x.png` } };
    input.categories[1] = { ...input.categories[1], image: { path: 'p.png' } };
    const result = questionInterchangeFromStoredRows(input);
    expect(result.success === false ? result.issues : result.success).toBe(true);
    if (!result.success) return;
    expect(result.notices).toEqual([
      { code: 'image_omitted', path: ['question_categories', 1] },
      { code: 'image_omitted', path: ['questions', 3] }
    ]);
    expect(result.data.questions[3]).not.toHaveProperty('image');
    expect(result.data.question_categories[1]).not.toHaveProperty('image');
  });

  it('answers unresolved_reference for a stored election id the lookup lacks', () => {
    const input = storedFixture();
    input.categories[0] = { ...input.categories[0], election_ids: [uuid(999)] };
    const result = questionInterchangeFromStoredRows(input);
    expect(result).toEqual({
      success: false,
      issues: [
        { code: 'unresolved_reference', path: ['question_categories', 0, 'elections', 0], params: { id: uuid(999) } }
      ]
    });
  });

  it('answers unresolved_reference for a stored constituency id the lookup lacks', () => {
    const input = storedFixture();
    input.questions[6] = { ...input.questions[6], constituency_ids: [uuid(998)] };
    const result = questionInterchangeFromStoredRows(input);
    expect(result).toEqual({
      success: false,
      issues: [{ code: 'unresolved_reference', path: ['questions', 6, 'constituencies', 0], params: { id: uuid(998) } }]
    });
  });

  it('answers unresolved_reference for a question whose category_id names no given category', () => {
    const input = storedFixture();
    input.questions[0] = { ...input.questions[0], category_id: uuid(997) };
    const result = questionInterchangeFromStoredRows(input);
    expect(result).toEqual({
      success: false,
      issues: [{ code: 'unresolved_reference', path: ['questions', 0, 'category'], params: { id: uuid(997) } }]
    });
  });

  it('answers missing_external_id for a row without an external id', () => {
    const input = storedFixture();
    input.questions[2] = { ...input.questions[2], external_id: null };
    const result = questionInterchangeFromStoredRows(input);
    expect(result).toEqual({
      success: false,
      issues: [{ code: 'missing_external_id', path: ['questions', 2, 'external_id'] }]
    });
  });

  it('answers the parse issues of a stored row the format refuses', () => {
    const input = storedFixture();
    input.questions[0] = { ...input.questions[0], choices: [{ id: 'a', label: 'A' }] };
    const result = questionInterchangeFromStoredRows(input);
    expect(result).toEqual({
      success: false,
      issues: [{ code: 'choices_not_allowed', path: ['questions', 0, 'choices'] }]
    });
  });
});
