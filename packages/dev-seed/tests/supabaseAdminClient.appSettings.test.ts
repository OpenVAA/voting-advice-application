/**
 * SupabaseAdminClient.updateAppSettings unit tests.
 *
 * The method deep-merges a partial settings object into the project's row with the `merge_jsonb_column` RPC, and asks it to replace the `SETTINGS_REPLACED_WHOLE` members whole. These tests hold the RPC call it makes.
 *
 * Pure I/O contract: `@supabase/supabase-js` is mocked and no database is contacted.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseAdminClient } from '../src/supabaseAdminClient';

const ROW_ID = '11111111-1111-4111-8111-111111111111';
const PROJECT_ID = '00000000-0000-0000-0000-0000000000aa';

// Hoisted with the mock below, so the state exists before the client module is imported.
const mockState = vi.hoisted(() => {
  const state: {
    rpcResults: Array<{ data: unknown; error: unknown }>;
    rpcCalls: Array<[string, Record<string, unknown>]>;
  } = {
    rpcResults: [],
    rpcCalls: []
  };
  return state;
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => {
    const rowLookup = {
      select: () => rowLookup,
      eq: () => rowLookup,
      single: async () => ({ data: { id: '11111111-1111-4111-8111-111111111111' }, error: null })
    };
    return {
      from: vi.fn(() => rowLookup),
      rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
        mockState.rpcCalls.push([name, args]);
        return mockState.rpcResults.shift() ?? { data: null, error: null };
      })
    };
  })
}));

describe('SupabaseAdminClient.updateAppSettings', () => {
  beforeEach(() => {
    mockState.rpcResults = [];
    mockState.rpcCalls = [];
  });

  it('merges the payload in one call that names the members replaced whole', async () => {
    const settings = {
      contestantApp: { servedEntityTypes: { organization: { registrationModes: ['email'] } } },
      access: { contestantEditing: 'open' }
    };

    await new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID).updateAppSettings(settings);

    expect(mockState.rpcCalls).toEqual([
      [
        'merge_jsonb_column',
        {
          p_table_name: 'app_settings',
          p_column_name: 'settings',
          p_row_id: ROW_ID,
          p_partial_data: settings,
          p_replaced_paths: ['contestantApp.servedEntityTypes']
        }
      ]
    ]);
  });

  it('throws when the merge is refused', async () => {
    mockState.rpcResults = [{ data: null, error: { message: 'denied' } }];

    await expect(
      new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID).updateAppSettings({ access: {} })
    ).rejects.toThrow('updateAppSettings: merge failed: denied');
  });
});
