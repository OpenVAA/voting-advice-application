/**
 * The writer's methods over an official nomination list: the call each makes for its own project and what each answer becomes. No log record carries a value of the list.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { OfficialListChange } from '@openvaa/app-shared';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const DATA = {
  elections: [],
  election: { id: 'e', round: 1, parent_required: false },
  constituencies: [],
  organizations: [],
  candidates: [],
  nominations: []
};
const CODE = '150190-999X';
const CHANGE: OfficialListChange = { action: 'confirm', id: 'n', version: 'v' };

const rpc = vi.fn();
const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
let writer: SupabaseAdminWriter;

beforeEach(() => {
  vi.clearAllMocks();
  writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
});

function answer(data: unknown, code?: string): void {
  rpc.mockResolvedValue({ data, error: code ? { code, message: CODE } : null });
}

describe('getOfficialListData', () => {
  it('reads the election asked for, or the first', async () => {
    answer(DATA);
    expect(await writer.getOfficialListData('e')).toEqual({ type: 'success', data: DATA });
    await writer.getOfficialListData();
    expect(rpc.mock.calls).toEqual([
      ['admin_official_list_data', { p_project_id: TEST_PROJECT_ID, p_election_id: 'e' }],
      ['admin_official_list_data', { p_project_id: TEST_PROJECT_ID }]
    ]);
  });

  it('answers not-found for no election, and a failure for an error or another shape', async () => {
    answer(null);
    expect(await writer.getOfficialListData()).toEqual({ type: 'not-found' });
    answer(null, '42501');
    expect(await writer.getOfficialListData()).toEqual({ type: 'failure' });
    answer({ ...DATA, extra: 1 });
    expect(await writer.getOfficialListData()).toEqual({ type: 'failure' });
  });
});

describe('matchIdentifiers', () => {
  it('answers whom the values name', async () => {
    const match = { matches: [{ index: 0, ids: ['c'] }], unidentified: ['d'] };
    answer(match);
    expect(await writer.matchIdentifiers({ kind: 'other', values: [CODE] })).toEqual({ type: 'success', ...match });
    expect(rpc).toHaveBeenCalledWith('admin_match_identifiers', {
      p_project_id: TEST_PROJECT_ID,
      p_kind: 'other',
      p_values: [CODE]
    });
  });

  it('names the election an age is counted on', async () => {
    answer({ matches: [], unidentified: [] });
    await writer.matchIdentifiers({ kind: 'birth_date', electionId: 'e', values: ['37'] });
    expect(rpc).toHaveBeenCalledWith('admin_match_identifiers', {
      p_project_id: TEST_PROJECT_ID,
      p_kind: 'birth_date',
      p_values: ['37'],
      p_election_id: 'e'
    });
  });

  it('logs a failure without a value', async () => {
    answer(null, '57014');
    expect(await writer.matchIdentifiers({ kind: 'other', values: [CODE] })).toEqual({ type: 'failure' });
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(CODE);
  });
});

describe('applyOfficialList', () => {
  it('answers how many were written, and the new candidates', async () => {
    answer({ written: 1, created: ['c'] });
    expect(await writer.applyOfficialList([CHANGE])).toEqual({ type: 'success', written: 1, created: ['c'] });
    expect(rpc).toHaveBeenCalledWith('admin_apply_official_list', {
      p_project_id: TEST_PROJECT_ID,
      p_changes: [CHANGE]
    });
  });

  it.each([
    ['OV007', 'changed'],
    ['P0002', 'not-found'],
    ['OV008', 'parent-required'],
    ['OV029', 'invalid'],
    ['OV112', 'contestant-limit'],
    ['23514', 'invalid'],
    ['XX000', 'failure']
  ])('answers which change was refused with %s and why', async (code, reason) => {
    answer({ refused: { index: 3, code } });
    expect(await writer.applyOfficialList([CHANGE])).toEqual({ type: 'refused', index: 3, reason });
  });

  it('answers forbidden for a caller who may not confirm', async () => {
    answer(null, '42501');
    expect(await writer.applyOfficialList([CHANGE])).toEqual({ type: 'forbidden' });
  });
});
