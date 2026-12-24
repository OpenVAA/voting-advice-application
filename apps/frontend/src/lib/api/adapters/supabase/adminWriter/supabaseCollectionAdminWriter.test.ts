/**
 * The writer's reads and writes of a described collection's rows: the columns and the project each carries, and what each database answer becomes.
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

type Answer = { data: unknown; error: { code: string } | null };

/** A writer whose every query is answered with `answer`, with the calls made on the query. */
function writerAnswering(answer: Answer) {
  const calls: Array<[string, ...Array<unknown>]> = [];
  const chain: Record<string, unknown> = {
    then: (resolve: (value: Answer) => unknown) => Promise.resolve(answer).then(resolve)
  };
  for (const method of ['select', 'eq', 'order', 'range', 'insert', 'update', 'delete', 'single', 'maybeSingle'])
    chain[method] = (...args: Array<unknown>) => {
      calls.push([method, ...args]);
      return chain;
    };
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: {
      from: (table: string) => {
        calls.push(['from', table]);
        return chain;
      }
    },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, calls };
}

function refusing(code: string) {
  return writerAnswering({ data: null, error: { code } }).writer;
}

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

describe('createCollectionRow', () => {
  it('inserts the values into the project', async () => {
    const { writer, calls } = writerAnswering({ data: { id: ID }, error: null });
    expect(await writer.createCollectionRow('alliances', { name: { en: 'New' } })).toEqual({ type: 'created', id: ID });
    expect(calls).toContainEqual(['insert', { name: { en: 'New' }, project_id: TEST_PROJECT_ID }]);
  });

  it.each([
    ['23505', 'duplicate'],
    ['23514', 'invalid'],
    ['P0001', 'invalid'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    expect(await refusing(code).createCollectionRow('alliances', {})).toEqual({ type });
  });
});

describe('saveCollectionRow', () => {
  it('sends the changes with the version the row was read with', async () => {
    const { writer, calls } = writerAnswering({ data: { updated_at: 'newer' }, error: null });
    expect(await writer.saveCollectionRow('organizations', ID, { name: null }, VERSION)).toEqual({
      type: 'saved',
      version: 'newer'
    });
    expect(calls).toContainEqual(['update', { name: null, updated_at: VERSION }]);
    expect(calls).toContainEqual(['eq', 'project_id', TEST_PROJECT_ID]);
  });

  it.each([
    ['OV007', 'changed'],
    ['23505', 'duplicate'],
    ['23514', 'invalid'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    expect(await refusing(code).saveCollectionRow('organizations', ID, {}, VERSION)).toEqual({ type });
  });
});

describe('deleteCollectionRow', () => {
  it('tells a deleted row from one that is not there', async () => {
    const gone = writerAnswering({ data: [{ id: ID }], error: null }).writer;
    expect(await gone.deleteCollectionRow('organizations', ID)).toEqual({ type: 'deleted' });
    const none = writerAnswering({ data: [], error: null }).writer;
    expect(await none.deleteCollectionRow('organizations', ID)).toEqual({ type: 'not-found' });
  });

  it.each([
    ['23503', 'notEmpty'],
    ['42501', 'forbidden'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    expect(await refusing(code).deleteCollectionRow('organizations', ID)).toEqual({ type });
  });
});
