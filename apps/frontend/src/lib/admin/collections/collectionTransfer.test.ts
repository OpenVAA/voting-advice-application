/**
 * The export and import made from the descriptions of a format's collections.
 */
import { describe, expect, it } from 'vitest';
import { defineCollectionTransfer } from './collectionTransfer';
import { SAMPLE_FORMAT, SAMPLE_TRANSFER, SAMPLES } from './fixtures/sampleCollection';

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
