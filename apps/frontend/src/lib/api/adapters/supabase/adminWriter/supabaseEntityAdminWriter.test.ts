/**
 * The writer's calls over the entities beyond their rows: the files uploaded with a save and removed when it does not land, the members of an alliance, and whether voters see an entity.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageFullError } from '#lib/api/base/storageFullError.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const images = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn() }));
vi.mock('../utils/entityImageUpload', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  uploadEntityImage: images.upload,
  removeUploadedEntityImages: images.remove
}));

const ID = '00000000-0000-4000-8000-00000000a001';
const QUESTION = '00000000-0000-4000-8000-00000000d001';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const FILE = new File(['x'], 'a.png', { type: 'image/png' });

type Answer = { data: unknown; error: { code: string } | null };

/** A writer whose queries are answered by table and whose calls by `rpcAnswer`. `queried`: every method called on a query, with the table. */
function writerAnswering(rpcAnswer: Answer, tables: Record<string, Answer> = {}) {
  const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) => rpcAnswer);
  const queried = vi.fn<(table: string, method: string, ...args: Array<unknown>) => void>();
  function from(table: string) {
    const answer = tables[table];
    const chain: Record<string, unknown> = {
      then: (resolve: (value: Answer) => unknown) => Promise.resolve(answer).then(resolve)
    };
    for (const method of ['select', 'eq', 'not', 'order', 'range', 'maybeSingle'])
      chain[method] = (...args: Array<unknown>) => {
        queried(table, method, ...args);
        return chain;
      };
    return chain;
  }
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc, from },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, rpc, queried };
}

beforeEach(() => {
  images.remove.mockReset();
  images.upload.mockReset().mockResolvedValueOnce('one.png').mockResolvedValueOnce('two.png');
});

describe('saveCollectionRow with files', () => {
  const files = { image: FILE, answers: { [QUESTION]: FILE } };

  it('answers storage-full when a file has no room, removes those uploaded and saves nothing', async () => {
    images.upload.mockReset().mockResolvedValueOnce('one.png').mockRejectedValueOnce(new StorageFullError());
    const { writer, rpc } = writerAnswering({ data: null, error: null });
    expect(await writer.saveCollectionRow('candidates', ID, {}, VERSION, files)).toEqual({ type: 'storage-full' });
    expect(rpc).not.toHaveBeenCalled();
    expect(images.remove.mock.calls[0][1]).toEqual(['one.png']);
  });

  it('saves the paths of the uploaded files with the other changes', async () => {
    const { writer, rpc } = writerAnswering({ data: { id: ID, updated_at: VERSION }, error: null });
    const changes = { name: { en: 'New' }, answers: { other: null } };
    expect(await writer.saveCollectionRow('organizations', ID, changes, VERSION, files)).toMatchObject({
      type: 'saved'
    });
    expect(rpc).toHaveBeenCalledWith(
      'admin_save_entity',
      expect.objectContaining({
        p_values: {
          name: { en: 'New' },
          image: { path: 'one.png' },
          answers: { other: null, [QUESTION]: { value: { path: 'two.png' } } }
        }
      })
    );
    expect(images.remove).not.toHaveBeenCalled();
  });

  it('removes the uploaded files when the save is refused or an upload fails', async () => {
    const { writer, rpc } = writerAnswering({ data: null, error: { code: 'OV007' } });
    expect(await writer.saveCollectionRow('organizations', ID, {}, VERSION, files)).toEqual({ type: 'changed' });
    expect(images.remove).toHaveBeenLastCalledWith(expect.anything(), ['one.png', 'two.png']);
    rpc.mockClear();
    images.upload.mockReset().mockResolvedValueOnce('one.png').mockRejectedValueOnce(new Error('no'));
    expect(await writer.saveCollectionRow('organizations', ID, {}, VERSION, files)).toEqual({ type: 'failure' });
    expect(images.remove).toHaveBeenLastCalledWith(expect.anything(), ['one.png']);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('the members of an alliance', () => {
  it('are the organizations nominated under it, each once', async () => {
    const nominations = ['o2', 'o1', 'o1'].map((organization_id) => ({ organization_id, parent: { alliance_id: ID } }));
    const row = { id: ID, external_id: 'a-1', updated_at: VERSION };
    const other = { ...row, id: 'other' };
    const nominated = { data: nominations, error: null };
    const list = writerAnswering(
      { data: null, error: null },
      {
        alliances: { data: [row, other], error: null },
        nominations: nominated
      }
    );
    expect(await list.writer.listCollectionRows('alliances', ['member_ids'])).toEqual({
      type: 'success',
      rows: [
        { ...row, member_ids: ['o1', 'o2'] },
        { ...other, member_ids: null }
      ]
    });
    expect(list.queried).not.toHaveBeenCalledWith('nominations', 'eq', 'parent.alliance_id', expect.anything());
    const one = writerAnswering(
      { data: null, error: null },
      {
        alliances: { data: row, error: null },
        nominations: nominated
      }
    );
    expect(await one.writer.getCollectionRow('alliances', ID, ['member_ids'])).toMatchObject({
      row: { member_ids: ['o1', 'o2'] }
    });
    expect(one.queried).toHaveBeenCalledWith('nominations', 'eq', 'parent.alliance_id', ID);
  });
});

describe('getVoterVisibility', () => {
  it.each([
    ['no confirmed nomination', [], 'none'],
    ['a confirmed nomination', [{ id: 'n1' }], 'shown']
  ])('answers %s', async (_, data, nomination) => {
    const { writer } = writerAnswering({ data: true, error: null }, { nominations: { data, error: null } });
    expect(await writer.getVoterVisibility('candidates', ID)).toEqual({
      type: 'success',
      visibility: { open: true, nomination }
    });
  });

  it.each([
    ['a faction with a confirmed candidate', 'factions', [{ candidates: { confirmed: true } }], 'shown'],
    ['a faction without a candidate', 'factions', [], 'empty'],
    ['a faction whose only candidate is not confirmed', 'factions', [{ candidates: { confirmed: false } }], 'empty'],
    ['an alliance with a confirmed party', 'alliances', [{ organizations: { confirmed: true } }], 'shown'],
    ['an alliance without a confirmed party', 'alliances', [{ organizations: { confirmed: false } }], 'empty']
  ] as const)('answers %s', async (_, table, children, nomination) => {
    const { writer, queried } = writerAnswering(
      { data: true, error: null },
      { nominations: { data: [{ children }], error: null } }
    );
    expect(await writer.getVoterVisibility(table, ID)).toMatchObject({ visibility: { nomination } });
    expect(queried).toHaveBeenCalledWith('nominations', 'eq', 'children.confirmed', true);
  });

  it('reads no nomination for a new entity, and is null for a failed read', async () => {
    const added = writerAnswering({ data: false, error: null });
    expect(await added.writer.getVoterVisibility('factions')).toEqual({
      type: 'success',
      visibility: { open: false, nomination: 'none' }
    });
    const failing = writerAnswering({ data: true, error: null }, { nominations: { data: null, error: { code: 'X' } } });
    expect(await failing.writer.getVoterVisibility('factions', ID)).toEqual({ type: 'failure' });
  });
});
