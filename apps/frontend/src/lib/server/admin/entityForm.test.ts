/**
 * The image and the answers an entity's editor posts: a file, a removal, no change, and what the editor does not send.
 */
import { describe, expect, it } from 'vitest';
import { answerImageName } from '#lib/admin/collections/entityForm.ts';
import { SAMPLES } from '#lib/admin/collections/fixtures/sampleCollection.ts';
import { ALLIANCES, CANDIDATES } from '#lib/admin/entities/entities.ts';
import { removalName } from '#lib/admin/imageUpload.ts';
import { parseEntityForm } from './entityForm';

const QUESTION = '00000000-0000-4000-8000-00000000d001';
const IMAGE = new File(['x'], 'a.png', { type: 'image/png' });
const NOTHING = { changes: {}, files: {}, errors: [] };

function formOf(fields: Record<string, string | File>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

describe('parseEntityForm', () => {
  it('reads nothing from the form of another collection, nor from an empty file input', () => {
    expect(parseEntityForm(SAMPLES, formOf({ image: IMAGE }))).toEqual(NOTHING);
    expect(parseEntityForm(CANDIDATES, formOf({ image: new File([], '') }))).toEqual(NOTHING);
  });

  it('reads files and removals, of the image and of the answers', () => {
    const name = answerImageName(QUESTION);
    expect(parseEntityForm(CANDIDATES, formOf({ image: IMAGE, [name]: IMAGE }))).toEqual({
      ...NOTHING,
      files: { image: IMAGE, answers: { [QUESTION]: IMAGE } }
    });
    expect(
      parseEntityForm(CANDIDATES, formOf({ [removalName('image')]: 'true', [removalName(name)]: 'true' }))
    ).toEqual({ ...NOTHING, changes: { image: null, answers: { [QUESTION]: null } } });
  });

  it('reads no answers of an entity that has none', () => {
    expect(parseEntityForm(ALLIANCES, formOf({ answers: 'x' }))).toEqual(NOTHING);
  });

  it.each(['x', '{"x":{"value":1}}', `{"${QUESTION}":1}`])('refuses the answers %s', (answers) => {
    expect(parseEntityForm(CANDIDATES, formOf({ answers }))).toBeNull();
  });
});
