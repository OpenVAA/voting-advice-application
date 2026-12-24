/**
 * The writer's methods over mass mails: the call each makes for its own project, the group a mail goes to, and what each answer becomes.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { contestantFilterFields, contestantFiltersOf } from './contestantFilters';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const rpc = vi.fn();
const invoke = vi.fn();
let writer: SupabaseAdminWriter;

beforeEach(() => {
  vi.clearAllMocks();
  writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc, functions: { invoke } },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  rpc.mockResolvedValue({ data: null, error: null });
});

const FILTERS = { unanswered: 'all', confirmed: false, party: 'p' } as const;

describe('the filters of the contestant list', () => {
  it('are written under the database keys and read back', () => {
    const fields = contestantFilterFields({ ...FILTERS, state: undefined });
    expect(fields).toEqual({ unanswered: 'all', confirmed: false, organization_id: 'p' });
    expect(contestantFiltersOf({ ...fields, unknown: 1 })).toEqual(FILTERS);
  });
});

describe('createMailing', () => {
  it('names the chosen contestants, or the search that finds them', async () => {
    rpc.mockResolvedValue({ data: 'm', error: null });
    expect(await writer.createMailing('candidate', { ids: ['a'] })).toEqual({ type: 'success', id: 'm' });
    await writer.createMailing('candidate', { q: 'oak', filters: FILTERS });
    const base = { p_project_id: TEST_PROJECT_ID, p_entity_type: 'candidate' };
    expect(rpc.mock.calls).toEqual([
      ['admin_create_mailing', { ...base, p_ids: ['a'], p_query: null, p_filters: null }],
      [
        'admin_create_mailing',
        {
          ...base,
          p_ids: null,
          p_query: 'oak',
          p_filters: { unanswered: 'all', confirmed: false, organization_id: 'p' }
        }
      ]
    ]);
  });
});

describe('the other writes', () => {
  it.each([
    ['admin_save_mailing', () => writer.saveMailing('m', {}, 'v'), { p_templates: {}, p_expected_updated_at: 'v' }],
    ['admin_delete_mailing', () => writer.deleteMailing('m'), {}],
    ['admin_stop_mailing', () => writer.stopMailing('m'), {}],
    ['admin_continue_mailing', () => writer.continueMailing('m'), {}]
  ])('%s names the mailing and answers each refusal', async (call, write, fields) => {
    expect(await write()).toEqual({ type: 'success' });
    expect(rpc).toHaveBeenCalledWith(call, { p_project_id: TEST_PROJECT_ID, p_mailing_id: 'm', ...fields });
    for (const [code, type] of [
      ['OV007', 'changed'],
      ['P0002', 'not-found'],
      ['42501', 'forbidden'],
      ['22023', 'invalid'],
      ['XX000', 'failure']
    ]) {
      rpc.mockResolvedValueOnce({ data: null, error: { code } });
      expect(await write()).toEqual({ type });
    }
  });
});

describe('the reads', () => {
  it('asks for the page, and answers a missing mailing and an answer of another shape', async () => {
    rpc.mockResolvedValueOnce({ data: { total: 0, rows: [] }, error: null });
    expect(await writer.listMailings(3)).toEqual({ type: 'success', list: { total: 0, rows: [] } });
    expect(rpc).toHaveBeenCalledWith('admin_list_mailings', {
      p_project_id: TEST_PROJECT_ID,
      p_limit: 50,
      p_offset: 100
    });
    expect(await writer.getMailing('m')).toEqual({ type: 'not-found' });
    rpc.mockResolvedValue({ data: { id: 'm' }, error: null });
    expect(await writer.getMailing('m')).toEqual({ type: 'failure' });
    expect(await writer.listMailings(1)).toEqual({ type: 'failure' });
  });
});

describe('the operations of the Edge Function', () => {
  it('carry the mailing, and the start what was confirmed', async () => {
    invoke.mockResolvedValueOnce({ data: { ok: true, result: { recipients: 7 } }, error: null });
    expect(await writer.startMailing('m', { digest: 'd', updated_at: 'v' })).toEqual({
      type: 'success',
      recipients: 7
    });
    expect(invoke).toHaveBeenCalledWith('contestant-admin', {
      body: { operation: 'mailing-start', project_id: TEST_PROJECT_ID, mailing_id: 'm', digest: 'd', updated_at: 'v' }
    });
    invoke.mockResolvedValueOnce({ data: { ok: false, refused: 'limit' }, error: null });
    expect(await writer.testMailing('m', 2)).toEqual({ type: 'refused', reason: 'limit' });
    invoke.mockResolvedValueOnce({ data: { ok: true, result: {} }, error: null });
    expect(await writer.previewMailing('m', 0)).toEqual({ type: 'failure' });
  });
});
