/**
 * The writer's reads and writes of a described collection's rows: the columns, the function, the project and the arguments each carries, and what each database answer becomes.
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
const ROW = { id: ID, external_id: 'e-1', updated_at: VERSION, name: { en: 'One' } };
const DELETION = {
  nominations: 1,
  links: 0,
  constituencies: 0,
  scopes: 0,
  stranded_nominations: 0,
  sole_scopes: 0
};

type Answer = { data: unknown; error: { code: string; details?: string } | null };

/** A writer whose every call and query is answered with `answer`, with the calls made on the query. */
function writerAnswering(answer: Answer) {
  const calls: Array<[string, ...Array<unknown>]> = [];
  const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) => answer);
  const chain: Record<string, unknown> = {
    then: (resolve: (value: Answer) => unknown) => Promise.resolve(answer).then(resolve)
  };
  for (const method of ['select', 'eq', 'order', 'range', 'limit', 'maybeSingle'])
    chain[method] = (...args: Array<unknown>) => {
      calls.push([method, ...args]);
      return chain;
    };
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: {
      rpc,
      from: (table: string) => {
        calls.push(['from', table]);
        return chain;
      }
    },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, calls, rpc };
}

function refusing(code: string, details?: string) {
  return writerAnswering({ data: null, error: { code, details } }).writer;
}

describe('hasRows', () => {
  it.each([
    [[{ id: ID }], true],
    [[], false]
  ])('reads at most one row of the project: %j', async (data, any) => {
    const { writer, calls } = writerAnswering({ data, error: null });
    expect(await writer.hasRows('question_categories')).toEqual({ type: 'success', any });
    expect(calls).toContainEqual(['from', 'question_categories']);
    expect(calls).toContainEqual(['eq', 'project_id', TEST_PROJECT_ID]);
    expect(calls).toContainEqual(['limit', 1]);
  });

  it('answers a failure for a read error', async () => {
    expect(await refusing('42P01').hasRows('candidates')).toEqual({ type: 'failure' });
  });
});

describe('listCollectionRows', () => {
  it('reads the named columns of the project in stored order, unset positions last', async () => {
    const { writer, calls } = writerAnswering({ data: [ROW], error: null });
    expect(await writer.listCollectionRows('elections', ['name', 'id'])).toEqual({ type: 'success', rows: [ROW] });
    expect(calls).toEqual(
      expect.arrayContaining([
        ['from', 'elections'],
        ['select', 'id, external_id, updated_at, name'],
        ['eq', 'project_id', TEST_PROJECT_ID],
        ['order', 'sort_order', { nullsFirst: false }],
        ['order', 'id']
      ])
    );
  });

  it('reads the links of a row as a sorted list of ids, or null', async () => {
    const { writer, calls } = writerAnswering({
      data: [
        { ...ROW, election_constituency_groups: [{ constituency_group_id: 'b' }, { constituency_group_id: 'a' }] },
        { ...ROW, election_constituency_groups: [] }
      ],
      error: null
    });
    expect(await writer.listCollectionRows('elections', ['constituency_group_ids'])).toEqual({
      type: 'success',
      rows: [
        { ...ROW, constituency_group_ids: ['a', 'b'] },
        { ...ROW, constituency_group_ids: null }
      ]
    });
    expect(calls).toContainEqual([
      'select',
      'id, external_id, updated_at, election_constituency_groups(constituency_group_id)'
    ]);
  });

  it('fails for a read error and for a row out of shape', async () => {
    expect(await refusing('42501').listCollectionRows('elections', [])).toEqual({ type: 'failure' });
    const { writer } = writerAnswering({ data: [{ id: ID }], error: null });
    expect(await writer.listCollectionRows('elections', [])).toEqual({ type: 'failure' });
  });
});

describe('getCollectionRow', () => {
  it('answers the row of the project, not-found or a failure', async () => {
    const { writer, calls } = writerAnswering({ data: ROW, error: null });
    expect(await writer.getCollectionRow('factions', ID, ['name'])).toEqual({ type: 'success', row: ROW });
    expect(calls).toContainEqual(['eq', 'id', ID]);
    expect(calls).toContainEqual(['eq', 'project_id', TEST_PROJECT_ID]);
    const none = writerAnswering({ data: null, error: null }).writer;
    expect(await none.getCollectionRow('factions', ID, [])).toEqual({ type: 'not-found' });
    expect(await refusing('XX000').getCollectionRow('factions', ID, [])).toEqual({ type: 'failure' });
  });
});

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
    ['OV112', 'contestant-limit'],
    ['23514', 'invalid'],
    ['22023', 'invalid'],
    ['P0001', 'invalid'],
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
    ['23503', 'inUse'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers a delete refused with %s as %s', async (code, type) => {
    expect(await refusing(code).deleteCollectionRow('elections', ID, DELETION)).toEqual({ type });
  });
});
