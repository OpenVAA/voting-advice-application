/**
 * The writer's methods over mass mails: the call each makes for its own project, the group a mail goes to, and what each answer becomes.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const rpc = vi.fn();
let writer: SupabaseAdminWriter;

beforeEach(() => {
  vi.clearAllMocks();
  writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  rpc.mockResolvedValue({ data: null, error: null });
});

const FILTERS = { unanswered: 'all', confirmed: false, party: 'p' } as const;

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
    ['admin_save_mailing', () => writer.saveMailing('m', {}, 'v'), { p_templates: {}, p_expected_version: 'v' }],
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

/** A mailing as the database answers it, without its group. */
const MAILING = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'message',
  entity_type: 'candidate',
  status: 'draft',
  subject: { en: 'Hi' },
  created_at: '2026-01-01T10:00:00+00:00',
  updated_at: '2026-01-01T10:00:00+00:00',
  started_at: null,
  finished_at: null,
  author: 'admin@example.org',
  stalled: false,
  counts: {},
  templates: { en: { subject: 'Hi', body: 'Dear' } },
  problems: []
};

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

  it.each([
    [{ ids: 2 }, { count: 2 }],
    [
      { query: 'oak', filters: { unanswered: 'all', confirmed: false, organization_id: 'p' } },
      { q: 'oak', filters: FILTERS }
    ]
  ])('answers the stored group %o as %o', async (stored, group) => {
    rpc.mockResolvedValue({ data: { ...MAILING, group: stored }, error: null });
    expect(await writer.getMailing(MAILING.id)).toEqual({ type: 'success', mailing: { ...MAILING, group } });
  });
});
