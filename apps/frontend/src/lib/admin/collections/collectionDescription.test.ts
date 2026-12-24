/**
 * A description of a collection: what it derives from the interchange collection, and the mistakes it throws on.
 */
import { describe, expect, it } from 'vitest';
import { choiceValuesOf, columnOf, defineAdminCollection, isRequired } from './collectionDescription';
import { defineCollectionTransfer } from './collectionTransfer';
import { SAMPLE_FORMAT, SAMPLE_TRANSFER, SAMPLES } from './fixtures/sampleCollection';

const { fields } = SAMPLES.interchange;

/** The sample description with parts replaced. */
function described(change: object) {
  return () =>
    defineAdminCollection({
      ...SAMPLES,
      format: SAMPLE_FORMAT,
      name: 'alliances',
      ...change
    } as unknown as Parameters<typeof defineAdminCollection<typeof SAMPLE_FORMAT, 'alliances'>>[0]);
}

describe('defineAdminCollection', () => {
  it('derives the name field, the columns to read and the collections to name rows of', () => {
    expect(SAMPLES.nameFields).toEqual(['name']);
    expect(SAMPLES.listColumns).toEqual(['name', 'seats', 'founded', 'status', 'home_id', 'region_ids']);
    expect(SAMPLES.rowColumns).toEqual([
      'name',
      'seats',
      'founded',
      'status',
      'home_id',
      'region_ids',
      'note',
      'moods',
      'active',
      'shade'
    ]);
    expect(SAMPLES.references).toEqual(['constituencies']);
  });

  it('declares a query that sorts by the listed columns alone', () => {
    expect(SAMPLES.query.parse(new URLSearchParams('q=a&sort=-seats&page=2'))).toEqual({
      q: 'a',
      sort: { column: 'seats', direction: 'descending' },
      page: 2
    });
    expect(SAMPLES.query.parse(new URLSearchParams('sort=note'))).toEqual({ page: 1 });
  });

  it('accepts the sample, and throws for a field without a control, a cell or words', () => {
    expect(described({})).not.toThrow();
    expect(described({ editor: ['custom_data'] })).toThrow('custom_data has no control in the editor');
    expect(described({ columns: ['name', 'custom_data'] })).toThrow('custom_data cannot be shown in the list');
    const status = { ...SAMPLES.fields.status, options: { open: 'adminApp.questions.title' } };
    expect(described({ fields: { ...SAMPLES.fields, status } })).toThrow('status has a value without words');
  });
});

describe('the fields', () => {
  it('store a reference in its column, and any other field under its key', () => {
    expect(columnOf(SAMPLES.interchange, 'home')).toBe('home_id');
    expect(columnOf(SAMPLES.interchange, 'note')).toBe('note');
  });

  it('require what cannot be cleared', () => {
    expect(['name', 'status', 'note', 'active'].filter((key) => isRequired(fields[key]))).toEqual(['name', 'status']);
  });

  it('list the values of a choice, required or not, and of a list of choices', () => {
    expect(choiceValuesOf(fields.status)).toEqual(['open', 'closed']);
    expect(choiceValuesOf(fields.moods)).toEqual(['open', 'closed']);
    expect(choiceValuesOf(fields.note)).toEqual([]);
  });
});

describe('defineCollectionTransfer', () => {
  it('names the kinds, the fields and the choices with the words of the description', () => {
    const { kinds, fieldLabel, valueLabel } = SAMPLE_TRANSFER.texts;
    expect(kinds.sample.name).toBe(SAMPLES.texts.kind);
    expect(fieldLabel('note', 'sample')).toBe(SAMPLES.fields.note.label);
    expect(fieldLabel('external_id', 'sample')).toBe('adminApp.collections.editor.externalId');
    expect(valueLabel?.({ at: 'field', field: 'status' }, 'open')).toBe(SAMPLES.fields.status.options!.open);
    expect(valueLabel?.({ at: 'field', field: 'note' }, 'open')).toBeUndefined();
  });

  it('throws for a collection of the format without a description', () => {
    expect(() => defineCollectionTransfer({ format: SAMPLE_FORMAT, collections: [], fileSlug: 'samples' })).toThrow(
      'no description of alliances'
    );
  });
});
