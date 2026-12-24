/**
 * The writer's reads of a described collection's rows: the columns and the project each carries, and what each database answer becomes.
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
  for (const method of ['select', 'eq', 'order', 'range', 'maybeSingle'])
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
