import { describe, expect, it } from 'vitest';
import { rowToFormModel } from '#lib/admin/questions/questionForm.ts';
import { allQuestionTypesDocument, storedSnapshot } from './fixtures/storedSnapshot';
import { categoryTypeOf, toEditorRow } from './toEditorRow';
import type { InterchangeQuestion } from '@openvaa/app-shared';

const LOCALES = ['en', 'fi', 'sv'];
const OPTIONS = { locales: LOCALES, defaultLocale: 'en' };

function deepFreeze<TValue>(value: TValue): TValue {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('toEditorRow', () => {
  const { snapshot } = storedSnapshot(allQuestionTypesDocument(), { locales: LOCALES });

  it.each(snapshot.questions.map((entry) => [entry.item.type, entry] as const))(
    '%s: is the identity on a stored question',
    (_, { item, row }) => {
      expect(rowToFormModel(toEditorRow(item, row, snapshot), OPTIONS)).toEqual(rowToFormModel(row, OPTIONS));
    }
  );

  it('maps the category to its uuid, or to a marker for a category the import creates', () => {
    const { item, row } = snapshot.questions[0];
    const economy = snapshot.categories.find(({ item }) => item.external_id === 'fx-cat-economy')!;
    expect(toEditorRow({ ...item, category: 'fx-cat-economy' }, row, snapshot).category_id).toBe(economy.id);
    expect(toEditorRow({ ...item, category: 'new-cat' }, row, snapshot).category_id).toBe('new:new-cat');
  });

  it('answers the category type of a stored or file category, and null for an auto category', () => {
    const fileCategories = [{ external_id: 'new-cat', category_type: 'info' as const }];
    expect(categoryTypeOf('fx-cat-economy', snapshot, fileCategories)).toBe('opinion');
    expect(categoryTypeOf('fx-cat-background', snapshot, fileCategories)).toBe('info');
    expect(categoryTypeOf('new-cat', snapshot, fileCategories)).toBe('info');
    expect(categoryTypeOf('fx-cat-economy', snapshot, [{ external_id: 'fx-cat-economy', category_type: 'info' }])).toBe(
      'info'
    );
    expect(categoryTypeOf('missing', snapshot, fileCategories)).toBeNull();
  });

  it('maps scope external ids to uuids and leaves out an id the project lacks', () => {
    const { item, row } = snapshot.questions.find(({ item }) => item.external_id === 'fx-q-ordinal')!;
    const result = toEditorRow({ ...item, elections: ['fx-el-2031', 'e9'], constituencies: [] }, row, snapshot);
    expect(result.election_ids).toEqual([snapshot.scope.elections['fx-el-2031']]);
    expect(result.constituency_ids).toEqual([]);
    expect(toEditorRow({ ...item, elections: undefined }, row, snapshot).election_ids).toBeNull();
  });

  it('keeps settings in custom_data and takes the id and version from the stored row', () => {
    const { item, row } = snapshot.questions.find(({ item }) => item.external_id === 'fx-q-number')!;
    const merged: InterchangeQuestion = { ...item, custom_data: { min: 1, max: 9 } };
    const updated = toEditorRow(merged, row, snapshot);
    expect(updated.custom_data).toEqual({ min: 1, max: 9 });
    expect(rowToFormModel(updated, OPTIONS).settings).toEqual({ min: '1', max: '9' });
    expect(updated.id).toBe(row.id);
    expect(updated.updated_at).toBe(row.updated_at);
    const created = toEditorRow({ ...merged, external_id: 'new-q', draft: undefined }, undefined, snapshot);
    expect(created.id).toBeUndefined();
    expect(created.updated_at).toBeUndefined();
    expect(created.draft).toBe(true);
  });

  it('does not change its inputs', () => {
    const fixture = storedSnapshot(allQuestionTypesDocument(), { locales: LOCALES });
    const frozen = deepFreeze(fixture.snapshot);
    const { item, row } = frozen.questions[6];
    const merged = deepFreeze({ ...item, elections: ['fx-el-2031'] });
    expect(() => toEditorRow(merged, row, frozen)).not.toThrow();
    expect(toEditorRow(merged, row, frozen).choices).not.toBe(item.choices);
  });
});
