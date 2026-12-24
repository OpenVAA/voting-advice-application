/**
 * `SupabaseAdminClient.bulkImport` sends a small dataset in one `bulk_import` call and an election-scale one in several.
 *
 * Pure I/O contract: `@supabase/supabase-js` is mocked and no database is contacted.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BULK_CALL_MAX_ROWS } from '../src/bulkCalls';
import { SupabaseAdminClient } from '../src/supabaseAdminClient';

/** What the mocked supabase-js client was asked to do, and the error its next calls answer with. */
const mockState = vi.hoisted(() => ({
  rpcCalls: [] as Array<[string, Record<string, unknown>]>,
  failAtCall: undefined as number | undefined
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      mockState.rpcCalls.push([name, args]);
      if (mockState.failAtCall === mockState.rpcCalls.length) {
        return { data: null, error: { message: 'canceling statement due to statement timeout' } };
      }
      const data = args.p_data as Record<string, Array<unknown>>;
      return {
        data: Object.fromEntries(
          Object.entries(data).map(([table, rows]) => [table, { created: rows.length, updated: 0 }])
        ),
        error: null
      };
    })
  }))
}));

const PROJECT_ID = '00000000-0000-0000-0000-0000000000aa';

function candidates(count: number): Array<Record<string, unknown>> {
  return Array.from({ length: count }, (_, i) => ({ external_id: `cand-${i}`, project_id: PROJECT_ID }));
}

function sentPayloads(): Array<Record<string, Array<Record<string, unknown>>>> {
  return mockState.rpcCalls.map(([name, args]) => {
    expect(name).toBe('bulk_import');
    return args.p_data as Record<string, Array<Record<string, unknown>>>;
  });
}

describe('SupabaseAdminClient.bulkImport call splitting', () => {
  beforeEach(() => {
    mockState.rpcCalls = [];
    mockState.failAtCall = undefined;
  });

  it('sends a dataset of BULK_CALL_MAX_ROWS rows in one bulk_import call and returns its result', async () => {
    const client = new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID);

    const result = await client.bulkImport({
      elections: [{ external_id: 'el-1' }],
      candidates: candidates(BULK_CALL_MAX_ROWS - 1)
    });

    const payloads = sentPayloads();
    expect(payloads).toHaveLength(1);
    expect(Object.keys(payloads[0])).toEqual(['elections', 'candidates']);
    expect(payloads[0].candidates).toHaveLength(BULK_CALL_MAX_ROWS - 1);
    expect(result).toEqual({
      elections: { created: 1, updated: 0 },
      candidates: { created: BULK_CALL_MAX_ROWS - 1, updated: 0 }
    });
  });

  it('sends a larger dataset in calls of at most BULK_CALL_MAX_ROWS rows, in order, and sums their results', async () => {
    const client = new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID);
    const rows = candidates(2 * BULK_CALL_MAX_ROWS + 1);

    const result = await client.bulkImport({ elections: [{ external_id: 'el-1' }], candidates: rows });

    const payloads = sentPayloads();
    expect(payloads).toHaveLength(3);
    expect(payloads[0].elections).toEqual([{ external_id: 'el-1' }]);
    expect(payloads.flatMap((payload) => payload.candidates ?? []).map((row) => row.external_id)).toEqual(
      rows.map((row) => row.external_id)
    );
    expect(result).toEqual({
      elections: { created: 1, updated: 0 },
      candidates: { created: 2 * BULK_CALL_MAX_ROWS + 1, updated: 0 }
    });
  });

  it('stops at a failed call and names it among the calls', async () => {
    const client = new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID);
    mockState.failAtCall = 2;

    await expect(client.bulkImport({ candidates: candidates(3 * BULK_CALL_MAX_ROWS) })).rejects.toThrow(
      'bulkImport failed: canceling statement due to statement timeout (call 2 of 3; call 1 is committed)'
    );
    expect(mockState.rpcCalls).toHaveLength(2);
  });

  it('keeps the single-call error message when there is one call', async () => {
    const client = new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID);
    mockState.failAtCall = 1;

    await expect(client.bulkImport({ candidates: candidates(1) })).rejects.toThrow(
      /^bulkImport failed: canceling statement due to statement timeout$/
    );
  });
});
