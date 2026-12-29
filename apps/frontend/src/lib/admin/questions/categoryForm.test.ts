import { describe, expect, it } from 'vitest';
import { changedCategoryFields, checkCategory, newCategoryFields, readCategoryForm } from './categoryForm';
import { MAX_INFO_LENGTH, MAX_NAME_LENGTH } from './formInputs';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
import type { QuestionCategoryFields } from '#lib/api/adminWriter.ts';
import type { CategoryFormResult } from './categoryForm';

const LOCALES = ['en', 'fi', 'sv'] as const;
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_ELECTION_ID = '45454545-4545-4545-8545-454545454545';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const FOREIGN_ID = '99999999-9999-4999-8999-999999999999';
const VERSION = '2026-12-14T10:00:00.123456+00:00';

const OPTIONS = {
  locales: LOCALES,
  scope: {
    elections: [{ id: ELECTION_ID }, { id: OTHER_ELECTION_ID }],
    constituencies: [{ id: CONSTITUENCY_ID }]
  }
};

/** A form with the given entries; a list value adds one entry per item, as a checkbox group posts. */
function formOf(entries: Record<string, string | Array<string>>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(entries))
    for (const item of Array.isArray(value) ? value : [value]) form.append(key, item);
  return form;
}

/** A complete form: a name, short name and description in every locale, a type and no scope. */
function fullForm(overrides: Record<string, string | Array<string>> = {}): FormData {
  return formOf({
    'name.en': 'Economy',
    'name.fi': 'Talous',
    'name.sv': 'Ekonomi',
    'short_name.en': 'Eco',
    'short_name.fi': 'Tal',
    'short_name.sv': 'Eko',
    'info.en': 'About money',
    'info.fi': 'Rahasta',
    'info.sv': 'Om pengar',
    category_type: 'info',
    ...overrides
  });
}

function stored(overrides: Partial<AdminQuestionCategoryRow> = {}): AdminQuestionCategoryRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    external_id: 'category-abcdefghij',
    name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi', da: 'Økonomi' },
    short_name: { en: 'Eco', fi: 'Tal', sv: 'Eko' },
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 3,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion',
    ...overrides
  };
}

function parsedFields(form: FormData): QuestionCategoryFields {
  const result = checkForm(form);
  if (result.type !== 'ok') throw new Error(`Expected ok, got ${JSON.stringify(result)}`);
  return result.fields;
}

/** Read and check a form as its page and the Command do. */
function checkForm(form: FormData): CategoryFormResult {
  return checkCategory(readCategoryForm(form, OPTIONS.locales), OPTIONS);
}

describe('readCategoryForm and checkCategory', () => {
  it('reads the localized texts per locale, trimmed, and the type', () => {
    const fields = parsedFields(fullForm({ 'name.en': '  Economy  ', 'info.sv': ' Om pengar\n' }));
    expect(fields.name).toEqual({ en: 'Economy', fi: 'Talous', sv: 'Ekonomi' });
    expect(fields.short_name).toEqual({ en: 'Eco', fi: 'Tal', sv: 'Eko' });
    expect(fields.info).toEqual({ en: 'About money', fi: 'Rahasta', sv: 'Om pengar' });
    expect(fields.category_type).toBe('info');
  });

  it('keeps a cleared locale as an empty text and ignores a locale outside the project', () => {
    const fields = parsedFields(fullForm({ 'name.fi': '   ', 'name.da': 'Økonomi' }));
    expect(fields.name).toEqual({ en: 'Economy', fi: '', sv: 'Ekonomi' });
  });

  it('an empty or absent default-locale name → nameMissing', () => {
    for (const form of [fullForm({ 'name.en': '  ' }), formOf({ 'name.fi': 'Talous', category_type: 'opinion' })]) {
      const result = checkForm(form);
      expect(result.type).toBe('invalid');
      if (result.type === 'invalid') expect(result.errors).toEqual([{ field: 'name', code: 'nameMissing' }]);
    }
  });

  it('a text over the bound → tooLong on its own field', () => {
    const long = 'x'.repeat(MAX_NAME_LENGTH + 1);
    expect(checkForm(fullForm({ 'name.fi': long }))).toMatchObject({
      type: 'invalid',
      errors: [{ field: 'name', code: 'tooLong' }]
    });
    expect(checkForm(fullForm({ 'short_name.sv': long }))).toMatchObject({
      type: 'invalid',
      errors: [{ field: 'short_name', code: 'tooLong' }]
    });
    expect(parsedFields(fullForm({ 'info.en': 'x'.repeat(MAX_INFO_LENGTH) })).info?.en).toHaveLength(MAX_INFO_LENGTH);
    expect(checkForm(fullForm({ 'info.en': 'x'.repeat(MAX_INFO_LENGTH + 1) }))).toMatchObject({
      type: 'invalid',
      errors: [{ field: 'info', code: 'tooLong' }]
    });
    expect(parsedFields(fullForm({ 'name.en': 'x'.repeat(MAX_NAME_LENGTH) })).name?.en).toHaveLength(MAX_NAME_LENGTH);
  });

  it('a type other than opinion or info → invalidType; an absent type → opinion', () => {
    for (const type of ['default', 'Opinion', '', 'info ']) {
      expect(checkForm(fullForm({ category_type: type }))).toMatchObject({
        type: 'invalid',
        errors: [{ field: 'category_type', code: 'invalidType' }]
      });
    }
    const form = fullForm();
    form.delete('category_type');
    expect(parsedFields(form).category_type).toBe('opinion');
  });

  it('nothing checked in a scope group → null for that column', () => {
    const fields = parsedFields(fullForm());
    expect(fields.election_ids).toBeNull();
    expect(fields.constituency_ids).toBeNull();
    expect(fields.entity_type).toBeNull();
  });

  it('reads the checked scope ids and entity types, each once', () => {
    const fields = parsedFields(
      fullForm({
        election_ids: [OTHER_ELECTION_ID, ELECTION_ID, OTHER_ELECTION_ID],
        constituency_ids: [CONSTITUENCY_ID],
        entity_type: ['organization', 'candidate']
      })
    );
    expect(fields.election_ids).toEqual([OTHER_ELECTION_ID, ELECTION_ID]);
    expect(fields.constituency_ids).toEqual([CONSTITUENCY_ID]);
    expect(fields.entity_type).toEqual(['organization', 'candidate']);
  });

  it('an election or constituency outside the project, or another entity type → unknownScope', () => {
    const cases: Array<Record<string, Array<string>>> = [
      { election_ids: [ELECTION_ID, FOREIGN_ID] },
      { constituency_ids: [FOREIGN_ID] },
      { election_ids: [`${ELECTION_ID} `] },
      { entity_type: ['candidate', 'alliance'] },
      { entity_type: ['faction'] }
    ];
    for (const overrides of cases) {
      expect(checkForm(fullForm(overrides))).toMatchObject({
        type: 'invalid',
        errors: [{ field: 'scope', code: 'unknownScope' }]
      });
    }
  });

  it('invalid carries every error and the submitted values back', () => {
    const result = checkForm(
      fullForm({ 'name.en': '', category_type: 'default', election_ids: [FOREIGN_ID], entity_type: ['candidate'] })
    );
    expect(result).toEqual({
      type: 'invalid',
      errors: [
        { field: 'name', code: 'nameMissing' },
        { field: 'category_type', code: 'invalidType' },
        { field: 'scope', code: 'unknownScope' }
      ],
      values: {
        name: { en: '', fi: 'Talous', sv: 'Ekonomi' },
        short_name: { en: 'Eco', fi: 'Tal', sv: 'Eko' },
        info: { en: 'About money', fi: 'Rahasta', sv: 'Om pengar' },
        category_type: 'default',
        election_ids: [FOREIGN_ID],
        constituency_ids: [],
        entity_type: ['candidate']
      }
    });
  });

  it('a file in place of a text is read as no text', () => {
    const form = fullForm();
    form.set('name.en', new File(['x'], 'x.txt'));
    expect(checkForm(form)).toMatchObject({
      type: 'invalid',
      errors: [{ field: 'name', code: 'nameMissing' }]
    });
  });
});

describe('newCategoryFields', () => {
  it('stores only the locales with text and null for a field with none', () => {
    const fields = newCategoryFields(
      parsedFields(fullForm({ 'name.fi': '', 'short_name.en': '', 'short_name.fi': '', 'short_name.sv': '' })),
      LOCALES
    );
    expect(fields).toEqual({
      name: { en: 'Economy', sv: 'Ekonomi' },
      short_name: null,
      info: { en: 'About money', fi: 'Rahasta', sv: 'Om pengar' },
      category_type: 'info',
      election_ids: null,
      constituency_ids: null,
      entity_type: null
    });
  });
});

describe('changedCategoryFields', () => {
  it('omits every unchanged key', () => {
    const form = fullForm({ 'info.en': '', 'info.fi': '', 'info.sv': '', category_type: 'opinion' });
    expect(changedCategoryFields(stored(), parsedFields(form), LOCALES)).toEqual({});
  });

  it('keeps a stored locale the form does not carry and removes a cleared one', () => {
    const form = fullForm({ 'name.fi': 'Talous ja työ', 'name.sv': '', category_type: 'opinion' });
    for (const locale of LOCALES) form.delete(`info.${locale}`);
    expect(changedCategoryFields(stored(), parsedFields(form), LOCALES)).toEqual({
      name: { en: 'Economy', fi: 'Talous ja työ', da: 'Økonomi' }
    });
  });

  it('writes a changed type and scope', () => {
    const form = fullForm({ election_ids: [ELECTION_ID], entity_type: ['organization'] });
    for (const locale of LOCALES) form.delete(`info.${locale}`);
    expect(changedCategoryFields(stored(), parsedFields(form), LOCALES)).toEqual({
      category_type: 'info',
      election_ids: [ELECTION_ID],
      entity_type: ['organization']
    });
  });

  it('reads a scope as a set: order, and null against empty, are no change', () => {
    const form = fullForm({ election_ids: [OTHER_ELECTION_ID, ELECTION_ID], category_type: 'opinion' });
    for (const locale of LOCALES) form.delete(`info.${locale}`);
    const changes = changedCategoryFields(
      stored({ election_ids: [ELECTION_ID, OTHER_ELECTION_ID], constituency_ids: [] }),
      parsedFields(form),
      LOCALES
    );
    expect(changes).toEqual({});
  });

  it('keeps a stored entity type the form cannot show when the checked types change', () => {
    const form = fullForm({ entity_type: ['organization'], category_type: 'opinion' });
    for (const locale of LOCALES) form.delete(`info.${locale}`);
    expect(
      changedCategoryFields(stored({ entity_type: ['candidate', 'alliance'] }), parsedFields(form), LOCALES)
    ).toEqual({ entity_type: ['organization', 'alliance'] });
  });

  it('never names a column the page does not edit', () => {
    const changes = changedCategoryFields(
      stored({ name: null, short_name: null, info: null, category_type: 'info', election_ids: [ELECTION_ID] }),
      parsedFields(fullForm({ category_type: 'opinion' })),
      LOCALES
    );
    expect(Object.keys(changes).sort()).toEqual(['category_type', 'election_ids', 'info', 'name', 'short_name']);
    for (const key of [
      'color',
      'image',
      'subtype',
      'election_rounds',
      'custom_data',
      'draft',
      'sort_order',
      'external_id',
      'updated_at',
      'id'
    ])
      expect(changes).not.toHaveProperty(key);
  });
});
