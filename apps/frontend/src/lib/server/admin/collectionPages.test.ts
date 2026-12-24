/**
 * The server side of a described collection's pages, over the sample collection and a fake writer: the list, the editor, create, save and delete with every refusal, and an export that imports back.
 */
import { parseImportJson } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeWriter,
  NORTH,
  ROW_1,
  ROW_2,
  SAMPLE_DELETION,
  SAMPLE_FORMAT,
  SAMPLE_TRANSFER,
  sampleRows,
  SAMPLES,
  SOUTH,
  VERSION_1,
  VERSION_2
} from '#lib/admin/collections/fixtures/sampleCollection.ts';
import { CANDIDATES } from '#lib/admin/entities/entities.ts';
import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import {
  checkImport,
  commitImport,
  createRow,
  deleteRow,
  exportRows,
  loadCollectionEditor,
  loadCollectionList,
  previewDelete,
  saveRow
} from './collectionPages';
import type { AnyImportPatch } from '@openvaa/app-shared';
import type { ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type { CommitWriter } from './collectionPages';

const LOCALES = ['en', 'fi'];
const ADMITTED = { admitted: true, permissions: null };
const NO_PARAMS = new URLSearchParams();

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** The form of a delete made as it was shown. */
const EXPECTED = formOf({ expected: JSON.stringify(SAMPLE_DELETION) });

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
    expect(await createRow(SAMPLES, writer, formOf(VALID), LOCALES)).toEqual({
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
    expect(await createRow(SAMPLES, writer, formOf({}), LOCALES)).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'name' }, { field: 'status' }] }
    });
    expect(writer.createCollectionRow).not.toHaveBeenCalled();
  });

  it('draws a generated external id again once, and reports a given one that is taken', async () => {
    const writer = fakeWriter();
    writer.createCollectionRow.mockResolvedValueOnce({ type: 'duplicate' });
    expect(await createRow(SAMPLES, writer, formOf(VALID), LOCALES)).toMatchObject({ type: 'created' });
    const [first, second] = writer.createCollectionRow.mock.calls.map(([, columns]) => columns.external_id);
    expect(first).not.toBe(second);

    writer.createCollectionRow.mockResolvedValueOnce({ type: 'duplicate' });
    expect(await createRow(SAMPLES, writer, formOf({ ...VALID, external_id: 'mine' }), LOCALES)).toMatchObject({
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
    expect(await createRow(SAMPLES, writer, formOf(VALID), LOCALES)).toMatchObject({ status });
  });
});

describe('saveRow', () => {
  const same = { 'name.en': 'Alder', status: 'closed', expectedVersion: VERSION_2 };

  it('writes only the changed columns over the version the form was loaded with', async () => {
    const writer = fakeWriter();
    const form = formOf({ ...same, seats: '4' });
    expect(await saveRow(SAMPLES, writer, form, ROW_2, LOCALES)).toEqual({ type: 'saved', version: VERSION_2 });
    expect(writer.saveCollectionRow).toHaveBeenCalledWith('alliances', ROW_2, { seats: 4 }, VERSION_2, {});
  });

  it('writes nothing when nothing changed', async () => {
    const writer = fakeWriter();
    expect(await saveRow(SAMPLES, writer, formOf(same), ROW_2, LOCALES)).toMatchObject({ type: 'saved' });
    expect(writer.saveCollectionRow).not.toHaveBeenCalled();
  });

  it('refuses a stale version, whether read or told by the database, with the row as it now is', async () => {
    const writer = fakeWriter();
    const stale = formOf({ ...same, seats: '4', expectedVersion: VERSION_1 });
    const answer = { status: 409, data: { type: 'changed', current: { id: ROW_2 } } };
    expect(await saveRow(SAMPLES, writer, stale, ROW_2, LOCALES)).toMatchObject(answer);
    expect(writer.saveCollectionRow).not.toHaveBeenCalled();
    writer.saveCollectionRow.mockResolvedValue({ type: 'changed' });
    expect(await saveRow(SAMPLES, writer, formOf({ ...same, seats: '4' }), ROW_2, LOCALES)).toMatchObject(answer);
  });

  it('refuses a form without a version and a row that is gone', async () => {
    expect(await saveRow(SAMPLES, fakeWriter(), formOf(VALID), ROW_2, LOCALES)).toMatchObject({ status: 400 });
    expect(await saveRow(SAMPLES, fakeWriter(), formOf(same), NORTH, LOCALES)).toMatchObject({ status: 404 });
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
  const same = { first_name: 'Aino', last_name: 'Example', expectedVersion: VERSION_1 };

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
    await expect(
      loadCollectionEditor(CANDIDATES, writer, ADMITTED, ROW_1, () => Promise.reject(new Error('no')))
    ).rejects.toMatchObject({ status: 500 });
  });

  it('saves the image and the answers with the fields', async () => {
    const writer = fakeWriter([candidate]);
    const form = formOf({ ...same, confirmed: 'on', answers: JSON.stringify({ [QUESTION]: null }) });
    form.set('image', png);
    expect(await saveRow(CANDIDATES, writer, form, ROW_1, LOCALES)).toMatchObject({ type: 'saved' });
    expect(writer.saveCollectionRow).toHaveBeenCalledWith(
      'candidates',
      ROW_1,
      { confirmed: true, answers: { [QUESTION]: null } },
      VERSION_1,
      { image: expect.any(File) }
    );
  });

  it('saves nothing for a file that is not an image, or answers that are none', async () => {
    const writer = fakeWriter([candidate]);
    const form = formOf(same);
    form.set('image', new File(['x'], 'a.txt', { type: 'text/plain' }));
    expect(await saveRow(CANDIDATES, writer, form, ROW_1, LOCALES)).toMatchObject({
      status: 422,
      data: { errors: [{ field: 'image', code: 'invalidImage' }] }
    });
    const wrong = formOf({ ...same, answers: '{"x":1}' });
    expect(await saveRow(CANDIDATES, writer, wrong, ROW_1, LOCALES)).toMatchObject({ status: 400 });
    expect(writer.saveCollectionRow).not.toHaveBeenCalled();
  });
});

describe('saveRow over the electoral structure', () => {
  const form = formOf({ ...VALID, expectedVersion: VERSION_1 });

  it('puts a nesting in a circle on the parent', async () => {
    const writer = fakeWriter();
    writer.saveCollectionRow.mockResolvedValue({ type: 'cycle' });
    expect(await saveRow(SAMPLES, writer, form, ROW_1, LOCALES)).toMatchObject({
      status: 422,
      data: { type: 'invalid', errors: [{ field: 'parent', code: 'cycle' }] }
    });
  });

  it('names the nominations that contradict the save, and only counts them when they cannot be read', async () => {
    const writer = fakeWriter();
    writer.saveCollectionRow.mockResolvedValue({ type: 'nominations', total: 7, ids: ['n1'] });
    expect(await saveRow(SAMPLES, writer, form, ROW_1, LOCALES)).toMatchObject({
      status: 422,
      data: { reason: 'nominations', nominations: { total: 7, items: [{ id: 'n1', name: 'Nominee n1' }] } }
    });
    writer.listNominationNames.mockResolvedValue({ type: 'failure' });
    expect(await saveRow(SAMPLES, writer, form, ROW_1, LOCALES)).toMatchObject({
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
    expect(await deleteRow(CONSTITUENCIES, writer, EXPECTED, NORTH)).toEqual({ type: 'deleted' });
    expect(writer.deleteCollectionRow).toHaveBeenCalledWith('constituencies', NORTH, SAMPLE_DELETION);
    writer.deleteCollectionRow.mockResolvedValue({ type: 'changed' });
    expect(await deleteRow(CONSTITUENCIES, writer, EXPECTED, NORTH)).toMatchObject({
      status: 409,
      data: { reason: 'changed' }
    });
  });

  it('is refused without what was shown', async () => {
    const writer = fakeWriter();
    for (const form of [formOf({}), formOf({ expected: '{"nominations":0}' })])
      expect(await deleteRow(CONSTITUENCIES, writer, form, NORTH)).toMatchObject({ status: 400 });
    expect(writer.deleteCollectionRow).not.toHaveBeenCalled();
  });
});

describe('deleteRow', () => {
  it.each([
    ['notEmpty', 422, 'inUse'],
    ['not-found', 404, 'not-found'],
    ['forbidden', 403, undefined],
    ['failure', 500, undefined]
  ] as const)('answers %s with %i', async (type, status, reason) => {
    const writer = fakeWriter();
    writer.deleteCollectionRow.mockResolvedValue({ type });
    const answer = await deleteRow(SAMPLES, writer, EXPECTED, ROW_1);
    expect(answer).toMatchObject({ status });
    expect((answer as { data: { reason?: string } }).data.reason).toBe(reason);
  });

  it('deletes the row', async () => {
    expect(await deleteRow(SAMPLES, fakeWriter(), EXPECTED, ROW_1)).toEqual({ type: 'deleted' });
  });
});

describe('the export and the import', () => {
  /** The patch of a JSON file with the given items. */
  function patchOf(items: Array<object>): AnyImportPatch {
    const text = JSON.stringify({ format: SAMPLE_FORMAT.format, version: 1, alliances: items });
    const read = parseImportJson(SAMPLE_FORMAT, JSON.parse(text), { locales: LOCALES });
    if (!read.success) throw new Error(JSON.stringify(read.issues));
    return read.patch as unknown as AnyImportPatch;
  }

  /** What the browser posts to commit a patch it has checked and previewed. */
  async function commitForm(patch: AnyImportPatch) {
    const checked = await checkImport(
      SAMPLE_TRANSFER,
      fakeWriter(),
      formOf({ payload: JSON.stringify({ patch }) }),
      LOCALES
    );
    const { stored } = checked as { stored: ImportStoredRows };
    const plan = SAMPLE_TRANSFER.plan({ patch, checked: { stored }, locales: LOCALES, defaultLocale: 'en' });
    return formOf({ payload: JSON.stringify({ patch, versions: plan.commit?.versions ?? [], confirmed: [] }) });
  }

  const imported = vi.fn<CommitWriter>(async () => ({ type: 'imported', created: 1, updated: 1 }));

  it('exports every row, references by external id, and reports what the document leaves out', async () => {
    const answer = await exportRows(SAMPLE_TRANSFER, fakeWriter(), LOCALES);
    expect(answer).toMatchObject({
      type: 'exported',
      imageCount: 1,
      unservedLocales: ['de'],
      projectName: 'Sample project',
      document: {
        alliances: [
          { external_id: 'sample-1', name: { en: 'Birch', fi: 'Koivu' }, home: 'south', regions: ['north', 'south'] },
          { external_id: 'sample-2', status: 'closed' }
        ]
      }
    });
  });

  it('refuses an export of a row without an external id, naming the row', async () => {
    const rows = sampleRows();
    rows[1].external_id = null;
    expect(await exportRows(SAMPLE_TRANSFER, fakeWriter(rows), LOCALES)).toMatchObject({
      status: 422,
      data: { type: 'refusedRows', items: [{ kind: 'sample', id: ROW_2, code: 'missing_external_id' }] }
    });
  });

  it('finds nothing to import in its own export', async () => {
    const answer = await exportRows(SAMPLE_TRANSFER, fakeWriter(), LOCALES);
    const { alliances } = (answer as unknown as { document: { alliances: Array<object> } }).document;
    const form = await commitForm(patchOf(alliances));
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), form, LOCALES, imported)).toMatchObject({
      status: 400,
      data: { type: 'nothing' }
    });
    expect(imported).not.toHaveBeenCalled();
  });

  it('writes its own plan of an update and a create, with the stored text of unserved locales kept', async () => {
    const form = await commitForm(
      patchOf([
        { external_id: 'sample-1', name: { en: 'Silver birch' }, home: 'north' },
        { external_id: 'sample-3', name: { en: 'Elm' }, status: 'open' }
      ])
    );
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), form, LOCALES, imported)).toEqual({
      type: 'imported',
      created: 1,
      updated: 1
    });
    const [commit] = imported.mock.calls[0];
    expect(commit.items.alliances).toEqual([
      {
        external_id: 'sample-1',
        name: { en: 'Silver birch', fi: 'Koivu', de: 'Birke' },
        home: { external_id: 'north' }
      },
      { external_id: 'sample-3', name: { en: 'Elm' }, status: 'open' }
    ]);
    expect(commit.versions).toEqual([
      { kind: 'sample', external_id: 'sample-1', updated_at: VERSION_1 },
      { kind: 'sample', external_id: 'sample-3', updated_at: null }
    ]);
  });

  it('refuses a commit whose rows changed after the check, one with errors and one that is not a patch', async () => {
    const form = await commitForm(patchOf([{ external_id: 'sample-1', seats: 3 }]));
    const rows = sampleRows();
    rows[0].updated_at = VERSION_2;
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(rows), form, LOCALES, imported)).toMatchObject({
      status: 409,
      data: { type: 'stale', count: 1 }
    });
    const wrong = await commitForm(patchOf([{ external_id: 'sample-1', home: 'nowhere' }]));
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), wrong, LOCALES, imported)).toMatchObject({
      status: 422,
      data: { type: 'invalid', rows: 1 }
    });
    expect(
      await checkImport(SAMPLE_TRANSFER, fakeWriter(), formOf({ payload: '{"patch":{}}' }), LOCALES)
    ).toMatchObject({ status: 400 });
  });

  it.each(['cycle', 'nominations'] as const)('answers an import refused over its %s by that code', async (type) => {
    const form = await commitForm(patchOf([{ external_id: 'sample-1', seats: 3 }]));
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), form, LOCALES, async () => ({ type }))).toMatchObject({
      status: 422,
      data: { type }
    });
  });

  it('finds nothing to import in a list of references in another order', async () => {
    const form = await commitForm(patchOf([{ external_id: 'sample-1', regions: ['south', 'north'] }]));
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), form, LOCALES, imported)).toMatchObject({
      data: { type: 'nothing' }
    });
  });
});
