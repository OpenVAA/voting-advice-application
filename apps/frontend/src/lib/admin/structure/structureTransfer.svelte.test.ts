/**
 * The import of the electoral structure from a file to the server's commit: links that the file leaves out are kept and named, and removed only when the admin chooses it, in the preview and in the commit alike; one bad row, in each file format, is named and leaves nothing to commit.
 */
import { STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createImportSession } from '#lib/admin/collections/import/importSession.svelte.ts';
import { exportBlob } from '#lib/admin/collections/import/writeExportFile.ts';
import { checkImport, commitImport, exportRows } from '#lib/server/admin/transferPages.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import { STRUCTURE_TRANSFER } from './structure';
import { fakeWriter, VERSION_1 } from '../collections/fixtures/sampleCollection';
import type { ImportSession } from '#lib/admin/collections/import/importSession.svelte.ts';
import type { CollectionRow } from '#lib/api/adminWriter.ts';
import type { CommitWriter } from '#lib/server/admin/transferPages.ts';
import type { FakeCommandRun } from '#lib/testing/fakeCommands.testUtils.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

installResizeObserver();

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));

const { ImportPreview } = await import('#lib/admin/collections/import/components/index.ts');

const LOCALES = ['en', 'fi'];

function row(id: string, values: Record<string, unknown> = {}): CollectionRow {
  return { id: `id-${id}`, external_id: id, updated_at: VERSION_1, name: { en: id }, ...values };
}

/** An election held in two groups, one of which has three constituencies. */
const ROWS: Record<string, Array<CollectionRow>> = {
  elections: [row('election', { constituency_group_ids: ['id-regions', 'id-cities'] })],
  constituency_groups: [
    row('regions', { sort_order: 1, constituency_ids: ['id-north', 'id-south', 'id-west'] }),
    row('cities', { sort_order: 2, constituency_ids: ['id-north'] })
  ],
  constituencies: [row('north'), row('south'), row('west')]
};

function structureWriter() {
  const writer = fakeWriter();
  writer.listCollectionRows.mockImplementation(async (table) => ({ type: 'success', rows: ROWS[table] ?? [] }));
  return writer;
}

type StructureDocument = Record<'elections' | 'constituency_groups' | 'constituencies', Array<Record<string, unknown>>>;

/** The exported structure, for a test to edit into a file. */
async function exported(): Promise<StructureDocument> {
  const answer = await exportRows(STRUCTURE_TRANSFER, structureWriter(), LOCALES);
  return structuredClone((answer as { document: unknown }).document) as StructureDocument;
}

type Extension = 'json' | 'csv' | 'xlsx';

async function fileOf(document: StructureDocument, extension: Extension = 'json'): Promise<File> {
  const blob = await exportBlob(STRUCTURE_FORMAT, document, extension, { locales: LOCALES, expansion: 'all' });
  return new File([blob], `structure.${extension}`, { type: blob.type });
}

/** A session that posts to the server's own functions, over a write that records its commit. */
function serverSession() {
  const write = vi.fn<CommitWriter>(async () => ({ type: 'imported', created: 0, updated: 1 }));
  const post = vi.fn<FakeCommandRun>(async (name, given) => {
    const { transfer: _transfer, ...payload } = given as Record<string, unknown>;
    const reply =
      name === 'checkImport'
        ? await checkImport(STRUCTURE_TRANSFER, structureWriter(), payload, LOCALES)
        : await commitImport(STRUCTURE_TRANSFER, structureWriter(), payload, LOCALES, write);
    if ('status' in reply) return { type: 'failure', status: reply.status, data: reply.data };
    return { type: 'success', status: 200, data: reply };
  });
  const session = createImportSession({
    description: STRUCTURE_TRANSFER,
    commands: fakeAdminCommands(post),
    locales: LOCALES,
    defaultLocale: 'en'
  });
  return { session, write };
}

/** The structure's file with the regions group listing one stored constituency only. */
async function shorterFile(extension?: Extension): Promise<File> {
  const document = await exported();
  document.constituency_groups[0].constituencies = ['north'];
  return fileOf(document, extension);
}

function rowOf({ plan }: ImportSession, externalId: string) {
  return plan!.rows.find((planned) => planned.externalId === externalId)!;
}

describe('links that the file leaves out', () => {
  it.each(['json', 'csv', 'xlsx'] as const)(
    'are kept and named unless the admin removes them, from %s',
    async (ext) => {
      const { session, write } = serverSession();
      await session.choose(await shorterFile(ext));
      expect(session.plan!.leftOutLinks).toBe(2);
      expect(rowOf(session, 'regions')).toMatchObject({
        outcome: 'unchanged',
        notices: [{ code: 'linksKept', params: { ids: ['south', 'west'] } }]
      });
      expect(session.commitReason).toEqual({ kind: 'nothing' });

      session.setRemoveLinks(true);
      expect(session.plan!.leftOutLinks).toBe(2);
      expect(rowOf(session, 'regions')).toMatchObject({
        outcome: 'update',
        notices: [{ code: 'linksRemoved', params: { ids: ['south', 'west'] } }],
        changes: [{ before: ['north', 'south', 'west'], after: ['north'] }]
      });
      await session.commit();
      expect(session.step).toBe('result');
      expect(write.mock.calls[0][0].items).toEqual({
        elections: [],
        constituency_groups: [{ external_id: 'regions', constituencies: [{ external_id: 'north' }] }],
        constituencies: []
      });
    }
  );

  it('are kept beside a link the file adds', async () => {
    const document = await exported();
    document.constituency_groups[1].constituencies = ['south'];
    const { session, write } = serverSession();
    await session.choose(await fileOf(document));
    await session.commit();
    const [cities] = write.mock.calls[0][0].items.constituency_groups;
    expect(cities.constituencies).toHaveLength(2);
    expect(cities.constituencies).toEqual(expect.arrayContaining([{ external_id: 'north' }, { external_id: 'south' }]));
  });

  it('are none in a file that lists every link or gives no list', async () => {
    const document = await exported();
    delete document.elections[0].constituency_groups;
    const { session } = serverSession();
    await session.choose(await fileOf(document));
    expect(session.plan!.leftOutLinks).toBe(0);
    expect(session.plan!.summary).toMatchObject({ unchanged: 6, update: 0, notices: 0 });
  });

  it('are kept again when another file is read', async () => {
    const { session } = serverSession();
    await session.choose(await shorterFile());
    session.setRemoveLinks(true);
    await session.recheck();
    expect(session.removeLinks).toBe(false);
    expect(rowOf(session, 'regions').outcome).toBe('unchanged');
  });
});

describe('a file with one bad row', () => {
  it.each(['json', 'csv', 'xlsx'] as const)('names the row and leaves nothing to commit, from %s', async (ext) => {
    const document = await exported();
    document.elections[0].name = { en: 'Renamed' };
    document.constituencies[1].parent = 'nowhere';
    const { session, write } = serverSession();
    await session.choose(await fileOf(document, ext));
    expect(session.plan!.summary).toMatchObject({ update: 1, errors: 1 });
    expect(rowOf(session, 'south').issues).toMatchObject([{ code: 'unresolved_reference', params: { id: 'nowhere' } }]);
    expect(session.plan!.commit).toBeNull();
    await session.commit();
    expect(write).not.toHaveBeenCalled();
  });
});

describe('ImportPreview with links that the file leaves out', () => {
  let teardown: (() => void) | undefined;
  afterEach(() => teardown?.());

  it('shows the links in the open list of unchanged rows, and a choice that removes them', async () => {
    const { session } = serverSession();
    await session.choose(await shorterFile());
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(ImportPreview, {
      target,
      props: {
        description: STRUCTURE_TRANSFER,
        get plan() {
          return session.plan!;
        },
        read: session.read!,
        get removeLinks() {
          return session.removeLinks;
        },
        onRemoveLinks: (checked) => session.setRemoveLinks(checked)
      }
    });
    flushSync();
    teardown = () => {
      void unmount(component);
      target.remove();
    };

    function byTestId(testId: string): HTMLElement | null {
      return target.querySelector(`[data-testid="${testId}"]`);
    }
    expect(byTestId('admin-import-notice')?.textContent).toContain('"ids":"south and west"');
    expect(byTestId('admin-import-no-changes')?.textContent).toBe('adminApp.import.links.nothing');
    const checkbox = target.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(checkbox.checked).toBe(false);
    await expectNoAxeViolations(target);

    checkbox.click();
    flushSync();
    expect(byTestId('admin-import-section-update')?.textContent).toContain('adminApp.import.notices.linksRemoved');
    expect(byTestId('admin-import-no-changes')).toBeNull();
    expect(checkbox.checked).toBe(true);
    await expectNoAxeViolations(target);
  });
});
