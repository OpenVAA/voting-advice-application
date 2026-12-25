/**
 * `questionInterchangeFromStoredRows` — stored question and category rows as a question interchange document.
 *
 * Covers the round trip from stored rows built out of the shared fixture (uuids for ids and scopes, with lookup maps) back to a document that `parseQuestionInterchange` accepts and that equals the fixture, stored nulls becoming absent keys, an empty stored scope staying empty, the `image_omitted` notice, and the refusals `unresolved_reference` and `missing_external_id`.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { withUnservedText } from './core/unservedText';
import { parseQuestionInterchange, questionInterchangeFromStoredRows } from './questionInterchange';
import { QUESTION_FORMAT } from './questionInterchange.schema';
import type { StoredQuestionCategoryRow, StoredQuestionRow } from './questionInterchange';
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

describe('questionInterchangeFromStoredRows with unservedLocales: drop', () => {
  const locales = ['en', 'fi', 'sv'];

  /** The fixture with Danish and an unknown locale added to a category's name and to the ordinal question's name, info and choice labels. */
  function fixtureWithUnservedText(): ReturnType<typeof storedFixture> {
    const input = storedFixture();
    const categoryIndex = input.categories.findIndex(({ external_id }) => external_id === 'fx-cat-economy');
    const category = input.categories[categoryIndex];
    input.categories[categoryIndex] = { ...category, name: { ...(category.name as object), da: 'Økonomi' } };
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-ordinal');
    const question = input.questions[questionIndex];
    input.questions[questionIndex] = {
      ...question,
      name: { ...(question.name as object), da: 'Dansk navn' },
      info: { xx: 'Unknown' },
      choices: (question.choices as Array<{ id: string; label: Record<string, string> }>).map((choice) => ({
        ...choice,
        label: { ...choice.label, da: `da ${choice.id}` }
      }))
    };
    return input;
  }

  it('leaves out every unserved key, keeps the served values identical and lists the left-out locales', () => {
    const plain = questionInterchangeFromStoredRows({ ...storedFixture(), locales });
    const result = questionInterchangeFromStoredRows({
      ...fixtureWithUnservedText(),
      locales,
      unservedLocales: 'drop'
    });
    if (!plain.success || !result.success) throw new Error('expected success');
    expect(result.unservedLocales).toEqual(['da', 'xx']);
    expect(JSON.stringify(result.data)).not.toMatch(/"(da|xx)":/);
    const ordinal = result.data.questions.find(({ external_id }) => external_id === 'fx-q-ordinal');
    expect(ordinal).not.toHaveProperty('info');
    const plainOrdinal = plain.data.questions.find(({ external_id }) => external_id === 'fx-q-ordinal');
    expect(ordinal).toEqual({ ...plainOrdinal, info: undefined });
    expect(result.data.question_categories).toEqual(plain.data.question_categories);
  });

  it('answers the left-out text of the localized columns and choice labels by external id', () => {
    const result = questionInterchangeFromStoredRows({
      ...fixtureWithUnservedText(),
      locales,
      unservedLocales: 'drop'
    });
    if (!result.success) throw new Error('expected success');
    expect([...result.unservedText.question_categories]).toEqual([
      ['fx-cat-economy', { columns: { name: { da: 'Økonomi' } } }]
    ]);
    const ordinal = storedFixture().questions.find(({ external_id }) => external_id === 'fx-q-ordinal');
    const choiceIds = (ordinal?.choices as Array<{ id: string }>).map(({ id }) => id);
    expect([...result.unservedText.questions]).toEqual([
      [
        'fx-q-ordinal',
        {
          columns: { name: { da: 'Dansk navn' }, info: { xx: 'Unknown' } },
          choiceLabels: Object.fromEntries(choiceIds.map((id) => [id, { da: `da ${id}` }]))
        }
      ]
    ]);
  });

  it('answers no unserved text when the unserved keys are refused', () => {
    const result = questionInterchangeFromStoredRows({ ...storedFixture(), locales });
    if (!result.success) throw new Error('expected success');
    expect(result.unservedText.question_categories.size + result.unservedText.questions.size).toBe(0);
  });

  it('answers an empty list and the default document when every key is served', () => {
    const plain = questionInterchangeFromStoredRows({ ...storedFixture(), locales });
    const result = questionInterchangeFromStoredRows({ ...storedFixture(), locales, unservedLocales: 'drop' });
    if (!plain.success || !result.success) throw new Error('expected success');
    expect(result.unservedLocales).toEqual([]);
    expect(result.data).toEqual(plain.data);
  });

  it('still refuses an unserved key by default and under refuse', () => {
    for (const unservedLocales of [undefined, 'refuse'] as const) {
      const result = questionInterchangeFromStoredRows({ ...fixtureWithUnservedText(), locales, unservedLocales });
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.issues).toContainEqual(
        expect.objectContaining({ code: 'invalid_locale', params: { locale: 'da' } })
      );
    }
  });

  it('answers an empty unservedLocales list on the default path', () => {
    const result = questionInterchangeFromStoredRows({ ...storedFixture(), locales });
    if (!result.success) throw new Error('expected success');
    expect(result.unservedLocales).toEqual([]);
  });

  it('still refuses a row without an external id under drop', () => {
    const input = fixtureWithUnservedText();
    input.questions[2] = { ...input.questions[2], external_id: null };
    const result = questionInterchangeFromStoredRows({ ...input, locales, unservedLocales: 'drop' });
    expect(result).toEqual({
      success: false,
      issues: [{ code: 'missing_external_id', path: ['questions', 2, 'external_id'] }]
    });
  });

  it('leaves out the unserved locales of the localized records of custom_data and lists them', () => {
    const input = storedFixture();
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-text');
    const question = input.questions[questionIndex];
    input.questions[questionIndex] = {
      ...question,
      custom_data: { infoSections: { en: [{ title: 'T' }], da: [] }, terms: { da: [] }, arguments: { fi: [] } }
    };
    const result = questionInterchangeFromStoredRows({ ...input, locales, unservedLocales: 'drop' });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    expect(result.unservedLocales).toEqual(['da']);
    const text = result.data.questions.find(({ external_id }) => external_id === 'fx-q-text');
    expect(text?.custom_data).toEqual({ infoSections: { en: [{ title: 'T' }] }, arguments: { fi: [] } });
    expect(result.unservedText.questions.get('fx-q-text')).toEqual({
      customData: { infoSections: { da: [] }, terms: { da: [] } }
    });
  });

  it('writes the left-out custom_data text back into an update that changes another custom_data key', () => {
    const input = storedFixture();
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-text');
    const question = input.questions[questionIndex];
    input.questions[questionIndex] = {
      ...question,
      custom_data: { min: 1, infoSections: { en: [{ title: 'T' }], sv: [{ title: 'S' }] }, terms: { sv: [] } }
    };
    const result = questionInterchangeFromStoredRows({ ...input, locales: ['en', 'fi'], unservedLocales: 'drop' });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    const stored = result.data.questions.find(({ external_id }) => external_id === 'fx-q-text');
    const update = { external_id: 'fx-q-text', custom_data: { ...(stored?.custom_data as object), min: 2 } };
    const written = withUnservedText(
      QUESTION_FORMAT,
      { question_categories: [], questions: [update] },
      result.unservedText,
      'en'
    );
    expect(written.questions[0].custom_data).toEqual({
      min: 2,
      infoSections: { en: [{ title: 'T' }], sv: [{ title: 'S' }] },
      terms: { sv: [] }
    });
  });

  it('carries the range labels through an export and an update, with the unserved locales left out and written back', () => {
    const input = storedFixture();
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-text');
    const rangeLabels = { top: { en: 'Top', sv: 'Topp' }, bottom: { sv: 'Botten' } };
    input.questions[questionIndex] = { ...input.questions[questionIndex], custom_data: { rangeLabels } };
    const result = questionInterchangeFromStoredRows({ ...input, locales: ['en', 'fi'], unservedLocales: 'drop' });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    const exported = result.data.questions.find(({ external_id }) => external_id === 'fx-q-text');
    expect(exported?.custom_data).toEqual({ rangeLabels: { top: { en: 'Top' } } });
    expect(result.unservedLocales).toEqual(['sv']);
    expect(result.unservedText.questions.get('fx-q-text')).toEqual({
      customData: { 'rangeLabels.top': { sv: 'Topp' }, 'rangeLabels.bottom': { sv: 'Botten' } }
    });

    const update = { external_id: 'fx-q-text', custom_data: exported?.custom_data };
    const written = withUnservedText(
      QUESTION_FORMAT,
      { question_categories: [], questions: [update] },
      result.unservedText,
      'en'
    );
    expect(written.questions[0].custom_data).toEqual({ rangeLabels });
  });

  it('leaves the unserved locales of the filling info out of an export and answers them in unservedText', () => {
    const input = storedFixture();
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-text');
    const fillingInfo = { en: 'At most 100 characters.', sv: 'Högst 100 tecken.' };
    input.questions[questionIndex] = { ...input.questions[questionIndex], custom_data: { fillingInfo } };
    const result = questionInterchangeFromStoredRows({ ...input, locales: ['en', 'fi'], unservedLocales: 'drop' });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    const exported = result.data.questions.find(({ external_id }) => external_id === 'fx-q-text');
    expect(exported?.custom_data).toEqual({ fillingInfo: { en: 'At most 100 characters.' } });
    expect(result.unservedLocales).toEqual(['sv']);
    expect(result.unservedText.questions.get('fx-q-text')).toEqual({
      customData: { fillingInfo: { sv: 'Högst 100 tecken.' } }
    });

    const update = { external_id: 'fx-q-text', custom_data: exported?.custom_data };
    const written = withUnservedText(
      QUESTION_FORMAT,
      { question_categories: [], questions: [update] },
      result.unservedText,
      'en'
    );
    expect(written.questions[0].custom_data).toEqual({ fillingInfo });
  });

  it('keeps a filling info stored as a plain string as it is', () => {
    const input = storedFixture();
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-text');
    input.questions[questionIndex] = { ...input.questions[questionIndex], custom_data: { fillingInfo: 'Plain' } };
    const result = questionInterchangeFromStoredRows({ ...input, locales: ['en', 'fi'], unservedLocales: 'drop' });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    const exported = result.data.questions.find(({ external_id }) => external_id === 'fx-q-text');
    expect(exported?.custom_data).toEqual({ fillingInfo: 'Plain' });
    expect(result.unservedText.questions.has('fx-q-text')).toBe(false);
  });

  it('keeps a plain-string choice label and leaves a label with no served key as an empty object', () => {
    const input = storedFixture();
    const questionIndex = input.questions.findIndex(({ external_id }) => external_id === 'fx-q-categorical');
    const question = input.questions[questionIndex];
    const [first, second, ...rest] = question.choices as Array<{ id: string; label: unknown }>;
    input.questions[questionIndex] = {
      ...question,
      choices: [{ ...first, label: 'Plain' }, { ...second, label: { da: 'Kun dansk' } }, ...rest]
    };
    const result = questionInterchangeFromStoredRows({ ...input, locales, unservedLocales: 'drop' });
    if (!result.success) throw new Error(JSON.stringify(result.issues));
    expect(result.unservedLocales).toEqual(['da']);
    const categorical = result.data.questions.find(({ external_id }) => external_id === 'fx-q-categorical');
    const choices = categorical?.choices as Array<{ id: string; label: unknown }>;
    expect(choices).toHaveLength(rest.length + 2);
    expect(choices[0].label).toBe('Plain');
    expect(choices[1].label).toEqual({});
  });
});
