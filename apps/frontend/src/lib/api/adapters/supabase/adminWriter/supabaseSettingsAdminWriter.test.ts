/**
 * The writer's saves of settings: the function, the project and the arguments each carries, and what each database answer becomes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_SUPABASE_URL: 'http://localhost:54321', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key' }
}));

function writerAnswering(error: { code: string } | null) {
  const rpc = vi.fn(async () => ({ data: null, error }));
  const writer = new SupabaseAdminWriter({
    fetch: vi.fn(),
    client: { rpc },
    projectId: TEST_PROJECT_ID
  } as unknown as SupabaseAdapterConfig);
  return { writer, rpc };
}

const EXPECTED = [{ path: ['matching', 'minimumAnswers'] }];
const CHANGES = [{ path: ['matching', 'minimumAnswers'], value: 8 }];

afterEach(() => vi.restoreAllMocks());

describe('saving settings', () => {
  it('names the project, what was read and what changes', async () => {
    const { writer, rpc } = writerAnswering(null);
    expect(await writer.saveAppSettings(EXPECTED, CHANGES)).toEqual({ type: 'saved' });
    expect(await writer.saveProjectSettings({ name: 'a' }, { name: 'b' })).toEqual({ type: 'saved' });
    expect(await writer.saveTextOverrides({ a: { en: null } }, { a: { en: 'x' } })).toEqual({ type: 'saved' });
    expect(rpc.mock.calls).toEqual([
      ['admin_save_app_settings', { p_project_id: TEST_PROJECT_ID, p_expected: EXPECTED, p_changes: CHANGES }],
      [
        'admin_save_project_settings',
        { p_project_id: TEST_PROJECT_ID, p_expected: { name: 'a' }, p_changes: { name: 'b' } }
      ],
      [
        'admin_save_text_overrides',
        { p_project_id: TEST_PROJECT_ID, p_expected: { a: { en: null } }, p_changes: { a: { en: 'x' } } }
      ]
    ]);
  });

  it.each([
    ['OV007', 'changed'],
    ['42501', 'forbidden'],
    ['22023', 'invalid'],
    ['23514', 'invalid'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    const { writer } = writerAnswering({ code });
    expect(await writer.saveAppSettings(EXPECTED, CHANGES)).toEqual({ type });
  });
});
