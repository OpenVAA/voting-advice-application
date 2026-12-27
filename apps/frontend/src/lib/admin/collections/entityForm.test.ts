/**
 * What an entity's editor changes besides its fields, read from the form as the browser does and checked as the server does: a file, a removal, no change, and what the entity does not have.
 */
import { describe, expect, it } from 'vitest';
import { ALLIANCES, CANDIDATES } from '#lib/admin/entities/entities.ts';
import { removalName } from '#lib/admin/imageUpload.ts';
import { answerImageName, checkEntityParts, readEntityForm } from './entityForm';
import { SAMPLES } from './fixtures/sampleCollection';

const QUESTION = '00000000-0000-4000-8000-00000000d001';
const IMAGE = new File(['x'], 'a.png', { type: 'image/png' });
const NOTHING = { changes: {}, files: {}, errors: [] };

function read(fields: Record<string, string | File>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return readEntityForm(form);
}

describe('readEntityForm and checkEntityParts', () => {
  it('take nothing for another collection, nor from an empty file input', () => {
    expect(checkEntityParts(SAMPLES, read({ image: IMAGE }))).toEqual(NOTHING);
    expect(read({ image: new File([], '') })).toEqual({});
  });

  it('take files and removals, of the image and of the answers', () => {
    const name = answerImageName(QUESTION);
    expect(checkEntityParts(CANDIDATES, read({ image: IMAGE, [name]: IMAGE }))).toEqual({
      ...NOTHING,
      files: { image: IMAGE, answers: { [QUESTION]: IMAGE } }
    });
    expect(checkEntityParts(CANDIDATES, read({ [removalName('image')]: 'true', [removalName(name)]: 'true' }))).toEqual(
      { ...NOTHING, changes: { image: null, answers: { [QUESTION]: null } } }
    );
  });

  it('take no answers of an entity that has none', () => {
    expect(checkEntityParts(ALLIANCES, read({ answers: `{"${QUESTION}":null}` }))).toEqual(NOTHING);
  });

  it('refuse a file that is not an image, for the entity and for an answer', () => {
    const text = new File(['x'], 'a.txt', { type: 'text/plain' });
    const name = answerImageName(QUESTION);
    expect(checkEntityParts(CANDIDATES, read({ image: text, [name]: text })).errors).toEqual([
      { field: 'image', code: 'invalidImage' },
      { field: name, code: 'invalidImage' }
    ]);
  });
});
