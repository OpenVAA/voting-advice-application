/**
 * The writer's calls over the rows of the electoral structure and the entities: the function, the project and the arguments each carries, and what each database answer becomes.
 */
import { describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const ID = '00000000-0000-4000-8000-00000000a001';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const DELETION = {
  nominations: 1,
  links: 0,
  constituencies: 0,
  scopes: 0,
  strandedNominations: 0,
  soleScopes: 0
};

type Answer = { data: unknown; error: { code: string; details?: string } | null };

/** A writer whose every call and query is answered with `answer`. */
function writerAnswering(answer: Answer) {
  const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) => answer);
  const chain: Record<string, unknown> = {
    then: (resolve: (value: Answer) => unknown) => Promise.resolve(answer).then(resolve)
  };
  for (const method of ['select', 'eq', 'in']) chain[method] = () => chain;
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc, from: () => chain },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, rpc };
}

function refusing(code: string, details?: string) {
  return writerAnswering({ data: null, error: { code, details } }).writer;
}

describe('writing a row', () => {
  const saved = { data: { id: ID, updated_at: VERSION }, error: null };

  it('creates and saves through the function, a save over the version it was read with', async () => {
    const { writer, rpc } = writerAnswering(saved);
    const values = { name: { en: 'New' } };
    expect(await writer.createCollectionRow('elections', values)).toEqual({ type: 'created', id: ID });
    expect(rpc).toHaveBeenLastCalledWith('admin_save_structure_row', {
      p_project_id: TEST_PROJECT_ID,
      p_collection: 'elections',
      p_id: null,
      p_values: values
    });
    expect(await writer.saveCollectionRow('elections', ID, values, VERSION)).toEqual({
      type: 'saved',
      version: VERSION
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'admin_save_structure_row',
      expect.objectContaining({ p_id: ID, p_expected_version: VERSION })
    );
  });

  it('writes and deletes an entity through the functions for entities', async () => {
    const { writer, rpc } = writerAnswering(saved);
    await writer.createCollectionRow('factions', {});
    expect(rpc).toHaveBeenLastCalledWith('admin_save_entity', expect.objectContaining({ p_collection: 'factions' }));
    await writer.getRowDeletion('factions', ID);
    expect(rpc).toHaveBeenLastCalledWith('admin_entity_deletion', expect.objectContaining({ p_id: ID }));
    await writer.deleteCollectionRow('factions', ID, DELETION);
    expect(rpc).toHaveBeenLastCalledWith('admin_delete_entity', expect.objectContaining({ p_expected: DELETION }));
  });

  it.each([
    ['23505', 'duplicate'],
    ['23514', 'invalid'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers a create refused with %s as %s', async (code, type) => {
    expect(await refusing(code).createCollectionRow('elections', {})).toEqual({ type });
  });

  it.each([
    ['OV007', 'changed'],
    ['OV014', 'cycle'],
    ['23505', 'duplicate'],
    ['23514', 'invalid'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers a save refused with %s as %s', async (code, type) => {
    expect(await refusing(code).saveCollectionRow('constituencies', ID, {}, VERSION)).toEqual({ type });
  });

  it('tells the nominations that contradict a save, none named when the detail cannot be read', async () => {
    const detail = JSON.stringify({ total: 30, ids: [ID] });
    expect(await refusing('OV015', detail).saveCollectionRow('constituencies', ID, {}, VERSION)).toEqual({
      type: 'nominations',
      total: 30,
      ids: [ID]
    });
    expect(await refusing('OV015', 'x').saveCollectionRow('constituencies', ID, {}, VERSION)).toEqual({
      type: 'nominations',
      total: 0,
      ids: []
    });
  });
});

describe('deleting a row', () => {
  it('asks what the delete does, and sends that back with the delete', async () => {
    const { writer, rpc } = writerAnswering({ data: DELETION, error: null });
    expect(await writer.getRowDeletion('elections', ID)).toEqual({ type: 'success', deletion: DELETION });
    expect(await writer.deleteCollectionRow('elections', ID, DELETION)).toEqual({ type: 'deleted' });
    expect(rpc).toHaveBeenLastCalledWith('admin_delete_structure_row', {
      p_project_id: TEST_PROJECT_ID,
      p_collection: 'elections',
      p_id: ID,
      p_expected: DELETION
    });
  });

  it('fails for counts out of shape', async () => {
    const { writer } = writerAnswering({ data: { nominations: 1 }, error: null });
    expect(await writer.getRowDeletion('elections', ID)).toEqual({ type: 'failure' });
  });

  it.each([
    ['OV007', 'changed'],
    ['23503', 'notEmpty'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers a delete refused with %s as %s', async (code, type) => {
    expect(await refusing(code).deleteCollectionRow('elections', ID, DELETION)).toEqual({ type });
  });
});

describe('importStructure', () => {
  it('sums what was written', async () => {
    const { writer } = writerAnswering({
      data: { elections: { created: 1, updated: 2 }, constituencies: { created: 3, updated: 0 } },
      error: null
    });
    expect(await writer.importStructure({ elections: [] }, [])).toEqual({ type: 'imported', created: 4, updated: 2 });
  });

  it.each([
    ['OV007', 'changed'],
    ['OV014', 'cycle'],
    ['23514', 'invalid'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    expect(await refusing(code).importStructure({}, [])).toEqual({ type });
  });
});

describe('listNominationNames', () => {
  it('names who is nominated and where', async () => {
    const none = { candidates: null, organizations: null, factions: null, alliances: null, constituencies: null };
    const { writer } = writerAnswering({
      data: [
        {
          ...none,
          id: 'n1',
          candidates: { first_name: 'Aino', last_name: 'Example' },
          constituencies: { name: { en: 'North' } }
        },
        { ...none, id: 'n2', organizations: { name: { en: 'Party' } } }
      ],
      error: null
    });
    expect(await writer.listNominationNames(['n1', 'n2'])).toEqual({
      type: 'success',
      nominations: [
        { id: 'n1', name: 'Aino Example', constituency: { en: 'North' } },
        { id: 'n2', name: { en: 'Party' }, constituency: null }
      ]
    });
  });
});
