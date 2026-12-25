/**
 * The writer's import of the electoral structure and its read of who is nominated: what each database answer becomes.
 */
import { describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

type Answer = { data: unknown; error: { code: string } | null };

/** A writer whose every call and query is answered with `answer`. */
function writerAnswering(answer: Answer) {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: Answer) => unknown) => Promise.resolve(answer).then(resolve)
  };
  for (const method of ['select', 'eq', 'in']) chain[method] = () => chain;
  return new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc: async () => answer, from: () => chain },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
}

function refusing(code: string) {
  return writerAnswering({ data: null, error: { code } });
}

describe('importStructure', () => {
  it('sums what was written', async () => {
    const writer = writerAnswering({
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
    const writer = writerAnswering({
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
