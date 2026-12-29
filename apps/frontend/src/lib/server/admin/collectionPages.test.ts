/**
 * The server side of a described collection's pages, over the sample collection and a fake writer: the list, the editor, and create, save and delete with every refusal.
 */
import { log } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { readCollectionForm } from '#lib/admin/collections/collectionForm.ts';
import {
  fakeWriter,
  NORTH,
  ROW_1,
  ROW_2,
  SAMPLE_DELETION,
  SAMPLES,
  SOUTH,
  VERSION_1,
  VERSION_2
} from '#lib/admin/collections/fixtures/sampleCollection.ts';
import { CANDIDATES } from '#lib/admin/entities/entities.ts';
import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import {
  createRow,
  deleteRow,
  loadCollectionEditor,
  loadCollectionList,
  previewDelete,
  saveRow
} from './collectionPages';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';

const LOCALES = ['en', 'fi'];
const ADMITTED = { admitted: true, permissions: null };
const NO_PARAMS = new URLSearchParams();

/** What the browser reads of an editor's inputs. */
function valuesOf(fields: Record<string, string>, collection: AdminCollection = SAMPLES) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return readCollectionForm(collection, form, LOCALES);
}

const VALID = { 'name.en': 'Oak', status: 'open' };

describe('loadCollectionList', () => {
  it('answers a page of rows with the names they refer to', async () => {
    const data = await loadCollectionList(SAMPLES, fakeWriter(), ADMITTED, new URLSearchParams('sort=name'));
    expect(data.error).toBe(false);
    expect(data.page?.rows.map(({ id }) => id)).toEqual([ROW_2, ROW_1]);
    expect(data.page?.names.constituencies[NORTH]).toEqual({ en: 'North' });
  });

  it('reads nothing for a user who is not admitted, and refuses one known to lack the permission', async () => {
    const writer = fakeWriter();
    expect(await loadCollectionList(SAMPLES, writer, { admitted: false }, NO_PARAMS)).toMatchObject({ page: null });
    await expect(
      loadCollectionList(SAMPLES, writer, { admitted: true, permissions: ['feedback.read'] }, NO_PARAMS)
    ).rejects.toMatchObject({ status: 403 });
    expect(writer.listCollectionRows).not.toHaveBeenCalled();
  });

  it('says that the list could not be read', async () => {
    const writer = fakeWriter();
    writer.listCollectionRows.mockResolvedValue({ type: 'failure' });
    expect(await loadCollectionList(SAMPLES, writer, ADMITTED, NO_PARAMS)).toMatchObject({ page: null, error: true });
  });
});

describe('loadCollectionEditor', () => {
  it('answers the row, or none for a new one, and the rows to choose from', async () => {
    expect(await loadCollectionEditor(SAMPLES, fakeWriter(), ADMITTED, ROW_1)).toMatchObject({
      row: { id: ROW_1 },
      references: { constituencies: { [SOUTH]: { en: 'South' } } }
    });
    expect((await loadCollectionEditor(SAMPLES, fakeWriter(), ADMITTED)).row).toBeNull();
  });

  it('is a 404 for a row the project does not have', async () => {
    await expect(loadCollectionEditor(SAMPLES, fakeWriter(), ADMITTED, NORTH)).rejects.toMatchObject({ status: 404 });
  });
});

describe('createRow', () => {
  it('creates the row and answers its id', async () => {
    const writer = fakeWriter();
    expect(await createRow(SAMPLES, writer, valuesOf(VALID), LOCALES)).toEqual({
      type: 'created',
      id: 'new',
      code: null
    });
    expect(writer.createCollectionRow).toHaveBeenCalledWith(
      'alliances',
      expect.objectContaining({ name: { en: 'Oak' }, status: 'open', home_id: null })
    );
  });

  it('writes nothing for a form with errors', async () => {
    const writer = fakeWriter();
    expect(await createRow(SAMPLES, writer, valuesOf({}), LOCALES)).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'name' }, { field: 'status' }] }
    });
    expect(writer.createCollectionRow).not.toHaveBeenCalled();
  });

  it('draws a generated external id again once, and reports a given one that is taken', async () => {
    const writer = fakeWriter();
    writer.createCollectionRow.mockResolvedValueOnce({ type: 'duplicate' });
    expect(await createRow(SAMPLES, writer, valuesOf(VALID), LOCALES)).toMatchObject({ type: 'created' });
    const [first, second] = writer.createCollectionRow.mock.calls.map(([, columns]) => columns.external_id);
    expect(first).not.toBe(second);

    writer.createCollectionRow.mockResolvedValueOnce({ type: 'duplicate' });
    expect(await createRow(SAMPLES, writer, valuesOf({ ...VALID, external_id: 'mine' }), LOCALES)).toMatchObject({
      status: 422,
      data: {
        errors: [{ field: 'external_id', code: 'duplicateExternalId' }],
        values: { external_id: 'mine', status: 'open' }
      }
    });
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 422],
    ['failure', 500]
  ] as const)('answers a %s write with %i', async (type, status) => {
    const writer = fakeWriter();
    writer.createCollectionRow.mockResolvedValue({ type });
    expect(await createRow(SAMPLES, writer, valuesOf(VALID), LOCALES)).toMatchObject({ status });
  });
});

describe('saveRow', () => {
  const same = { 'name.en': 'Alder', status: 'closed' };

  function edit(fields: Record<string, string>, expectedVersion = VERSION_2) {
    return { id: ROW_2, expectedVersion, values: valuesOf(fields) };
  }

  it('writes only the changed columns over the version the form was loaded with', async () => {
    const writer = fakeWriter();
    expect(await saveRow(SAMPLES, writer, edit({ ...same, seats: '4' }), LOCALES)).toEqual({
      type: 'saved',
      version: VERSION_2
    });
    expect(writer.saveCollectionRow).toHaveBeenCalledWith('alliances', ROW_2, { seats: 4 }, VERSION_2, {});
  });

  it('writes nothing when nothing changed', async () => {
    const writer = fakeWriter();
    expect(await saveRow(SAMPLES, writer, edit(same), LOCALES)).toMatchObject({ type: 'saved' });
    expect(writer.saveCollectionRow).not.toHaveBeenCalled();
  });

  it('refuses a stale version, whether read or told by the database, with the row as it now is', async () => {
    const writer = fakeWriter();
    const stale = edit({ ...same, seats: '4' }, VERSION_1);
    const answer = { status: 409, data: { type: 'changed', current: { id: ROW_2 } } };
    expect(await saveRow(SAMPLES, writer, stale, LOCALES)).toMatchObject(answer);
    expect(writer.saveCollectionRow).not.toHaveBeenCalled();
    writer.saveCollectionRow.mockResolvedValue({ type: 'changed' });
    expect(await saveRow(SAMPLES, writer, edit({ ...same, seats: '4' }), LOCALES)).toMatchObject(answer);
  });

  it('refuses a row that is gone', async () => {
    expect(await saveRow(SAMPLES, fakeWriter(), { ...edit(same), id: NORTH }, LOCALES)).toMatchObject({ status: 404 });
  });
});

describe('the editor of an entity', () => {
  const QUESTION = '00000000-0000-4000-8000-00000000d001';
  const png = new File([new Uint8Array([0x89, 0x50])], 'a.png', { type: 'image/png' });
  const candidate = {
    id: ROW_1,
    external_id: 'c-1',
    updated_at: VERSION_1,
    first_name: 'Aino',
    last_name: 'Example',
    confirmed: false,
    image: { path: 'p.png' },
    answers: { [QUESTION]: { value: { path: 'q.png' } } }
  };
  const same = {
    id: ROW_1,
    expectedVersion: VERSION_1,
    values: { first_name: 'Aino', last_name: 'Example' }
  };

  it('is given what voters see, the questions, and the address of each stored image', async () => {
    const questions = { categories: [], questions: [] };
    const writer = fakeWriter([candidate]);
    const read = vi.fn(async () => questions);
    expect(await loadCollectionEditor(CANDIDATES, writer, ADMITTED, ROW_1, read)).toMatchObject({
      entity: {
        visibility: { open: true, nomination: 'shown' },
        questions,
        imageUrls: { image: '/storage/p.png', [`answer.${QUESTION}`]: '/storage/q.png' }
      }
    });
    expect((await loadCollectionEditor(CANDIDATES, writer, ADMITTED, undefined, read)).entity).toMatchObject({
      questions: null
    });
    expect(read).toHaveBeenCalledOnce();
  });

  it('is a logged 500 when the questions cannot be read', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    await expect(
      loadCollectionEditor(CANDIDATES, fakeWriter([candidate]), ADMITTED, ROW_1, () => Promise.reject(new Error('no')))
    ).rejects.toMatchObject({ status: 500 });
    expect(logged).toHaveBeenCalledExactlyOnceWith('[Admin App candidates] The questions could not be read.', {
      call: 'editor.questions'
    });
    logged.mockRestore();
  });

  it('saves the image and the answers with the fields', async () => {
    const writer = fakeWriter([candidate]);
    const edit = { ...same, values: { confirmed: true }, image: png, answers: { [QUESTION]: null } };
    expect(await saveRow(CANDIDATES, writer, edit, LOCALES)).toMatchObject({ type: 'saved' });
    expect(writer.saveCollectionRow).toHaveBeenCalledWith(
      'candidates',
      ROW_1,
      { confirmed: true, answers: { [QUESTION]: null } },
      VERSION_1,
      { image: png }
    );
  });

  it('saves nothing for a file that is not an image', async () => {
    const writer = fakeWriter([candidate]);
    const edit = { ...same, image: new File(['x'], 'a.txt', { type: 'text/plain' }) };
    expect(await saveRow(CANDIDATES, writer, edit, LOCALES)).toMatchObject({
      status: 422,
      data: { errors: [{ field: 'image', code: 'invalidImage' }] }
    });
    expect(writer.saveCollectionRow).not.toHaveBeenCalled();
  });
});

describe('saveRow over the electoral structure', () => {
  const edit = { id: ROW_1, expectedVersion: VERSION_1, values: valuesOf(VALID) };

  it('puts a nesting in a circle on the parent', async () => {
    const writer = fakeWriter();
    writer.saveCollectionRow.mockResolvedValue({ type: 'cycle' });
    expect(await saveRow(SAMPLES, writer, edit, LOCALES)).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'parent', code: 'cycle' }] }
    });
  });

  it('says that a file of the row has no room', async () => {
    const writer = fakeWriter();
    writer.saveCollectionRow.mockResolvedValue({ type: 'storage-full' });
    expect(await saveRow(SAMPLES, writer, edit, LOCALES)).toMatchObject({
      status: 422,
      data: { type: 'refused', reason: 'storage-full' }
    });
  });

  it('names the nominations that contradict the save, and only counts them when they cannot be read', async () => {
    const writer = fakeWriter();
    writer.saveCollectionRow.mockResolvedValue({ type: 'nominations', total: 7, ids: ['n1'] });
    expect(await saveRow(SAMPLES, writer, edit, LOCALES)).toMatchObject({
      status: 422,
      data: { reason: 'nominations', nominations: { total: 7, items: [{ id: 'n1', name: 'Nominee n1' }] } }
    });
    writer.listNominationNames.mockResolvedValue({ type: 'failure' });
    expect(await saveRow(SAMPLES, writer, edit, LOCALES)).toMatchObject({
      data: { nominations: { total: 7, items: [] } }
    });
  });
});

describe('a previewed delete', () => {
  it('answers what the delete does', async () => {
    const writer = fakeWriter();
    expect(await previewDelete(CONSTITUENCIES, writer, NORTH)).toEqual({ type: 'deletion', deletion: SAMPLE_DELETION });
    expect(writer.getRowDeletion).toHaveBeenCalledWith('constituencies', NORTH);
    writer.getRowDeletion.mockResolvedValue({ type: 'not-found' });
    expect(await previewDelete(CONSTITUENCIES, writer, NORTH)).toMatchObject({ status: 404 });
  });

  it('is made only as it was shown', async () => {
    const writer = fakeWriter();
    expect(await deleteRow(CONSTITUENCIES, writer, NORTH, SAMPLE_DELETION)).toEqual({ type: 'deleted' });
    expect(writer.deleteCollectionRow).toHaveBeenCalledWith('constituencies', NORTH, SAMPLE_DELETION);
    writer.deleteCollectionRow.mockResolvedValue({ type: 'changed' });
    expect(await deleteRow(CONSTITUENCIES, writer, NORTH, SAMPLE_DELETION)).toMatchObject({
      status: 409,
      data: { type: 'deleteRefused', reason: 'changed' }
    });
  });
});

describe('deleteRow', () => {
  it.each([
    ['inUse', 422, 'inUse'],
    ['not-found', 404, 'not-found'],
    ['forbidden', 403, undefined],
    ['failure', 500, undefined]
  ] as const)('answers %s with %i', async (type, status, reason) => {
    const writer = fakeWriter();
    writer.deleteCollectionRow.mockResolvedValue({ type });
    const answer = await deleteRow(SAMPLES, writer, ROW_1, SAMPLE_DELETION);
    expect(answer).toMatchObject({ status });
    expect((answer as { data: { reason?: string } }).data.reason).toBe(reason);
  });

  it('deletes the row', async () => {
    expect(await deleteRow(SAMPLES, fakeWriter(), ROW_1, SAMPLE_DELETION)).toEqual({ type: 'deleted' });
  });
});
