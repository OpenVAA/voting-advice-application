import { describe, expect, it } from 'vitest';
import { addedReasons, categoryReadiness, questionReadiness, READINESS_REASON_CODES } from './readiness';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';

const LOCALES = ['en', 'fi', 'sv', 'da', 'et', 'fr', 'lb'] as const;
const OTHERS = ['fi', 'sv', 'da', 'et', 'fr', 'lb'];
const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const VERSION = '2026-12-13T10:00:00.123456+00:00';

/** Text in every one of the given locales. */
function inAll(text: string, locales: ReadonlyArray<string> = LOCALES): Record<string, string> {
  return Object.fromEntries(locales.map((locale) => [locale, `${text} ${locale}`]));
}

/** A ready text question, with the given overrides. */
function question(overrides: Partial<AdminQuestionRow> = {}): AdminQuestionRow {
  return {
    id: '22222222-2222-4222-8222-000000000001',
    external_id: null,
    name: inAll('Question'),
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: null,
    draft: false,
    updated_at: VERSION,
    category_id: CATEGORY_ID,
    type: 'text',
    choices: null,
    ...overrides
  };
}

/** A ready category, with the given overrides. */
function category(overrides: Partial<AdminQuestionCategoryRow> = {}): AdminQuestionCategoryRow {
  return {
    id: CATEGORY_ID,
    external_id: 'category-0123456789',
    name: inAll('Category'),
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: null,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion',
    ...overrides
  };
}

describe('questionReadiness', () => {
  it('is ready with a name in all seven locales', () => {
    expect(questionReadiness(question(), LOCALES)).toEqual([]);
  });

  it('names the locales a name is missing in, in the order given', () => {
    const name = inAll('Question', ['en', 'da', 'et', 'fr', 'lb']);
    expect(questionReadiness(question({ name }), LOCALES)).toEqual([{ code: 'nameMissing', locales: ['fi', 'sv'] }]);
  });

  it('counts a whitespace-only name as missing', () => {
    const name = { ...inAll('Question'), sv: '   ' };
    expect(questionReadiness(question({ name }), LOCALES)).toEqual([{ code: 'nameMissing', locales: ['sv'] }]);
  });

  it('counts a null name as missing in every locale', () => {
    expect(questionReadiness(question({ name: null }), LOCALES)).toEqual([
      { code: 'nameMissing', locales: [...LOCALES] }
    ]);
  });

  it('names a partly translated short name', () => {
    expect(questionReadiness(question({ short_name: { en: 'Q' } }), LOCALES)).toEqual([
      { code: 'fieldMissing', field: 'short_name', locales: OTHERS }
    ]);
  });

  it('names a partly translated description', () => {
    expect(questionReadiness(question({ info: { en: 'More', fi: ' ' } }), LOCALES)).toEqual([
      { code: 'fieldMissing', field: 'info', locales: OTHERS }
    ]);
  });

  it('accepts an empty or absent short name and description', () => {
    expect(questionReadiness(question({ short_name: null, info: {} }), LOCALES)).toEqual([]);
    expect(questionReadiness(question({ short_name: {}, info: { en: '  ' } }), LOCALES)).toEqual([]);
  });

  it('refuses a choice question with fewer than two choices', () => {
    expect(
      questionReadiness(question({ type: 'singleChoiceOrdinal', choices: [{ id: 'a', label: 'Yes' }] }), LOCALES)
    ).toEqual([{ code: 'choicesTooFew' }]);
    expect(questionReadiness(question({ type: 'preferenceOrder', choices: null }), LOCALES)).toEqual([
      { code: 'choicesTooFew' }
    ]);
  });

  it('names the locales choice labels are missing in', () => {
    const choices = [
      { id: 'a', label: { en: 'No' } },
      { id: 'b', label: { en: 'Yes' } }
    ];
    expect(questionReadiness(question({ type: 'singleChoiceCategorical', choices }), LOCALES)).toEqual([
      { code: 'choiceLabelsMissing', locales: OTHERS }
    ]);
  });

  it('counts a plain-string choice label as present in every locale', () => {
    const choices = [
      { id: '1', label: 'No' },
      { id: '2', label: 'Yes' }
    ];
    expect(questionReadiness(question({ type: 'multipleChoiceCategorical', choices }), LOCALES)).toEqual([]);
  });

  it('asks no choices of a text question', () => {
    expect(questionReadiness(question({ type: 'text', choices: null }), LOCALES)).toEqual([]);
  });

  it('lists every reason in the fixed order', () => {
    const reasons = questionReadiness(
      question({
        name: { en: 'Q' },
        short_name: { fi: 'K' },
        info: { sv: 'I' },
        type: 'singleChoiceOrdinal',
        choices: [{ id: 'a', label: { en: 'Only' } }]
      }),
      ['en', 'fi']
    );
    expect(reasons).toEqual([
      { code: 'nameMissing', locales: ['fi'] },
      { code: 'fieldMissing', field: 'short_name', locales: ['en'] },
      { code: 'fieldMissing', field: 'info', locales: ['en', 'fi'] },
      { code: 'choicesTooFew' },
      { code: 'choiceLabelsMissing', locales: ['fi'] }
    ]);
    expect(reasons.map(({ code }) => code).every((code) => READINESS_REASON_CODES.includes(code))).toBe(true);
  });
});

describe('categoryReadiness', () => {
  it('is ready with a name in every locale and ready questions', () => {
    expect(categoryReadiness(category(), [question()], LOCALES)).toEqual([]);
  });

  it('applies the name, short name and description rules to the category', () => {
    expect(
      categoryReadiness(category({ name: { en: 'C' }, short_name: { en: 'C' }, info: { fi: 'I' } }), [], ['en', 'fi'])
    ).toEqual([
      { code: 'nameMissing', locales: ['fi'] },
      { code: 'fieldMissing', field: 'short_name', locales: ['fi'] },
      { code: 'fieldMissing', field: 'info', locales: ['en'] }
    ]);
  });

  it('names a non-draft question that is not ready', () => {
    const unready = question({ id: '22222222-2222-4222-8222-000000000002', name: { en: 'Q' } });
    expect(categoryReadiness(category(), [question(), unready], LOCALES)).toEqual([
      { code: 'questionsNotReady', questionIds: [unready.id] }
    ]);
  });

  it('ignores a draft question that is not ready', () => {
    const draft = question({ draft: true, name: null });
    expect(categoryReadiness(category(), [draft], LOCALES)).toEqual([]);
  });
});

describe('addedReasons', () => {
  it('leaves out what the item already lacked, locale by locale and field by field', () => {
    const before = [
      { code: 'nameMissing' as const, locales: ['fi'] },
      { code: 'fieldMissing' as const, field: 'info' as const, locales: ['fi'] },
      { code: 'choicesTooFew' as const }
    ];
    expect(addedReasons(before, before)).toEqual([]);
    expect(
      addedReasons(before, [
        { code: 'nameMissing', locales: ['fi', 'sv'] },
        { code: 'fieldMissing', field: 'short_name', locales: ['fi'] },
        { code: 'choicesTooFew' }
      ])
    ).toEqual([
      { code: 'nameMissing', locales: ['sv'] },
      { code: 'fieldMissing', field: 'short_name', locales: ['fi'] }
    ]);
  });
});
