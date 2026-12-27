/**
 * The server side of an export and import, over the sample collection and a fake writer: an export that imports back, the plan that is written, and every refusal.
 */
import { parseImportJson } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeWriter,
  ROW_2,
  SAMPLE_FORMAT,
  SAMPLE_TRANSFER,
  sampleRows,
  VERSION_1,
  VERSION_2
} from '#lib/admin/collections/fixtures/sampleCollection.ts';
import { checkImport, commitImport, exportRows } from './transferPages';
import type { AnyImportPatch } from '@openvaa/app-shared';
import type { ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type { CommitWriter } from './transferPages';

const LOCALES = ['en', 'fi'];

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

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

  it.each(['cycle', 'nominations', 'parent-unconfirmed', 'contestant-limit'] as const)(
    'answers an import refused over its %s by that code',
    async (type) => {
      const form = await commitForm(patchOf([{ external_id: 'sample-1', seats: 3 }]));
      expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), form, LOCALES, async () => ({ type }))).toMatchObject({
        status: 422,
        data: { type }
      });
    }
  );

  it('finds nothing to import in a list of references in another order', async () => {
    const form = await commitForm(patchOf([{ external_id: 'sample-1', regions: ['south', 'north'] }]));
    expect(await commitImport(SAMPLE_TRANSFER, fakeWriter(), form, LOCALES, imported)).toMatchObject({
      data: { type: 'nothing' }
    });
  });
});
