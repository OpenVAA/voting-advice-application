/**
 * The writer's calls of an entity and a project import: the function, the project and the arguments each carries, what each database answer becomes, and that a registration code reaches no log.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

const VERSION = '2026-12-24T10:00:00.123456+00:00';
const CODE = 'ABCD-EFGH';
const RESULT = {
  created: 1,
  updated: 0,
  nominations: 1,
  invited: 0,
  codes: [{ type: 'candidate', external_id: 'aino', code: CODE }]
};

type Answer = { data: unknown; error: { code: string; details?: string } | null };

function writerAnswering(answer: Answer) {
  const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) => answer);
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, rpc };
}

const COMMIT = {
  items: { candidates: [{ external_id: 'aino', first_name: 'Aino' }] },
  versions: [
    { kind: 'candidate', external_id: 'aino', updated_at: null },
    { kind: 'nomination', id: 'nomination-1', updated_at: VERSION }
  ],
  confirmed: []
} as unknown as Parameters<SupabaseAdminWriter['importProject']>[0];

afterEach(() => vi.restoreAllMocks());

describe.each([
  ['importEntities', 'admin_import_entities'],
  ['importProject', 'admin_import_project']
] as const)('%s', (method, name) => {
  it('posts the items with the versions of their rows, and answers the codes', async () => {
    const { writer, rpc } = writerAnswering({ data: RESULT, error: null });
    expect(await writer[method](COMMIT)).toEqual({ type: 'imported', ...RESULT });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(name, {
      p_project_id: TEST_PROJECT_ID,
      p_data: COMMIT.items,
      p_versions: [COMMIT.versions[0]]
    });
  });

  it.each([
    ['OV007', 'changed'],
    ['OV029', 'invalid'],
    ['OV112', 'contestant-limit'],
    ['42501', 'forbidden'],
    ['XX000', 'failure'],
    ['57014', 'failure']
  ])('answers %s as %s', async (code, type) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { writer } = writerAnswering({ data: null, error: { code } });
    expect(await writer[method](COMMIT)).toEqual({ type });
  });

  it('logs no code of an answer that is out of shape', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { writer } = writerAnswering({ data: { ...RESULT, created: 'one' }, error: null });
    expect(await writer[method](COMMIT)).toEqual({ type: 'failure' });
    expect(JSON.stringify(log.mock.calls)).not.toContain(CODE);
  });
});

describe('the content rules on a project import', () => {
  it('states the confirmation only when there are confirmed questions', async () => {
    const answer = Object.assign(Promise.resolve({ data: RESULT, error: null }), { setHeader: vi.fn() });
    const writer = new SupabaseAdminWriter({
      fetch: vi.fn(),
      client: { rpc: () => answer },
      projectId: TEST_PROJECT_ID
    } as unknown as SupabaseAdapterConfig);
    await writer.importProject(COMMIT);
    expect(answer.setHeader).not.toHaveBeenCalled();
    await writer.importProject({ ...COMMIT, confirmed: ['question-1'] });
    expect(answer.setHeader).toHaveBeenCalledExactlyOnceWith('x-openvaa-confirm', 'answers');
  });

  it.each([
    ['OV020', 'changed'],
    ['OV021', 'incomplete']
  ])('answers %s as %s', async (code, type) => {
    expect(await writerAnswering({ data: null, error: { code } }).writer.importProject(COMMIT)).toEqual({ type });
  });
});

describe('getEntityReach', () => {
  it('answers who can be reached, and refuses an answer out of shape', async () => {
    const reach = {
      modes: { candidate: ['email'], organization: [] },
      reached: [{ type: 'candidate', external_id: 'aino', account: true, email: null }]
    };
    expect(await writerAnswering({ data: reach, error: null }).writer.getEntityReach()).toEqual({
      type: 'success',
      reach
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await writerAnswering({ data: {}, error: null }).writer.getEntityReach()).toEqual({ type: 'failure' });
    expect(await writerAnswering({ data: null, error: { code: '42501' } }).writer.getEntityReach()).toEqual({
      type: 'forbidden'
    });
  });
});
