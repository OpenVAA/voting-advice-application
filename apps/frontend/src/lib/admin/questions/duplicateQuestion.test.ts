import { describe, expect, it, vi } from 'vitest';
import { duplicatedQuestionFields, hasOwnMedia } from './duplicateQuestion';
import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
import type * as I18n from '#lib/i18n/index.ts';

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  catalogMessageIn: (_key: string, { name }: { name: string }, locale: string) => `${name} (copy, ${locale})`
}));

function storedRow(overrides: Partial<AdminQuestionEditorRow> = {}): AdminQuestionEditorRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    external_id: 'question-abcdefghij',
    name: { en: 'Taxes' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: '2026-12-14T10:00:00.123456+00:00',
    category_id: '22222222-2222-4222-8222-222222222222',
    type: 'number',
    choices: null,
    custom_data: null,
    allow_open: true,
    required: true,
    ...overrides
  };
}

describe('duplicatedQuestionFields', () => {
  it('marks the name as a copy in each language it is written in', () => {
    const { name } = duplicatedQuestionFields(storedRow({ name: { en: 'Tax', fi: 'Vero', sv: ' ' } }));
    expect(name).toEqual({ en: 'Tax (copy, en)', fi: 'Vero (copy, fi)', sv: ' ' });
  });

  it('copies what the editor sets, and neither the row itself nor its media', () => {
    const question = storedRow({ custom_data: { video: { title: 'V' }, hero: { emoji: 'X' }, min: 1 } });
    const fields = duplicatedQuestionFields(question);
    expect(fields).toMatchObject({ type: question.type, category_id: question.category_id, custom_data: { min: 1 } });
    for (const key of ['id', 'external_id', 'sort_order', 'draft', 'updated_at'])
      expect(fields).not.toHaveProperty(key);
    expect(hasOwnMedia(question)).toBe(true);
    expect(hasOwnMedia({ custom_data: fields.custom_data ?? null })).toBe(false);
  });
});
