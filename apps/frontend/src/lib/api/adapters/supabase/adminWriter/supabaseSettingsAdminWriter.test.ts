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

describe('getNominatedTypes', () => {
  const TABLES = {
    candidate: 'candidates',
    organization: 'organizations',
    faction: 'factions',
    alliance: 'alliances'
  } as const;

  /** A confirmed nomination, named by its type. */
  function nomination(type: keyof typeof TABLES, parent: string | null = null, confirmed = true) {
    return {
      id: type,
      entity_type: type,
      parent_nomination_id: parent,
      candidates: null,
      organizations: null,
      factions: null,
      alliances: null,
      [TABLES[type]]: { confirmed }
    };
  }

  function writerReading(data: Array<unknown> | null, error: { code: string; message: string } | null = null) {
    const eq = vi.fn();
    const builder = {
      select: () => builder,
      eq: (...args: Array<unknown>) => (eq(...args), builder),
      order: () => builder,
      range: async () => ({ data, error })
    };
    const writer = new SupabaseAdminWriter({
      fetch: vi.fn(),
      client: { from: () => builder },
      projectId: TEST_PROJECT_ID
    } as unknown as SupabaseAdapterConfig);
    return { writer, eq };
  }

  const NONE = { candidate: false, organization: false, alliance: false };

  it.each([
    [
      'everything is confirmed',
      [
        nomination('candidate', 'faction'),
        nomination('faction', 'organization'),
        nomination('organization', 'alliance'),
        nomination('alliance')
      ],
      { candidate: true, organization: true, alliance: true }
    ],
    ['a candidate is under nothing', [nomination('candidate')], { ...NONE, candidate: true }],
    ['the candidate is not confirmed', [nomination('candidate', null, false)], NONE],
    [
      'the party of a candidate is not confirmed',
      [nomination('candidate', 'organization'), nomination('organization', null, false)],
      NONE
    ],
    ['the nomination of the party of a candidate is not confirmed', [nomination('candidate', 'organization')], NONE],
    [
      'the alliance above the party of a candidate is not confirmed',
      [
        nomination('candidate', 'organization'),
        nomination('organization', 'alliance'),
        nomination('alliance', null, false)
      ],
      NONE
    ],
    [
      'no party of an alliance is confirmed',
      [nomination('alliance'), nomination('organization', 'alliance', false)],
      NONE
    ],
    ['nothing is nominated', [], NONE]
  ])('answers what voters see when %s', async (_, rows, nominated) => {
    const { writer, eq } = writerReading(rows);
    expect(await writer.getNominatedTypes()).toEqual({ type: 'success', nominated });
    expect(eq).toHaveBeenCalledWith('confirmed', true);
  });

  it('answers a failed read as a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { writer } = writerReading(null, { code: 'XX000', message: 'failed' });
    expect(await writer.getNominatedTypes()).toEqual({ type: 'failure' });
  });
});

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

  it('saves both kinds together in one call, a kind without changes as null', async () => {
    const { writer, rpc } = writerAnswering(null);
    const app = { expected: EXPECTED, changes: CHANGES };
    expect(await writer.saveSettingsTogether(app, { expected: { name: 'a' }, changes: { name: 'b' } })).toEqual({
      type: 'saved'
    });
    expect(await writer.saveSettingsTogether(app, null)).toEqual({ type: 'saved' });
    expect(rpc.mock.calls).toEqual([
      [
        'admin_save_settings',
        {
          p_project_id: TEST_PROJECT_ID,
          p_app_expected: EXPECTED,
          p_app_changes: CHANGES,
          p_project_expected: { name: 'a' },
          p_project_changes: { name: 'b' }
        }
      ],
      [
        'admin_save_settings',
        {
          p_project_id: TEST_PROJECT_ID,
          p_app_expected: EXPECTED,
          p_app_changes: CHANGES,
          p_project_expected: null,
          p_project_changes: null
        }
      ]
    ]);
  });

  it.each([
    ['OV007', 'changed'],
    ['42501', 'forbidden'],
    ['22023', 'invalid'],
    ['23514', 'invalid'],
    ['OV112', 'contestant-limit'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    const { writer } = writerAnswering({ code });
    expect(await writer.saveAppSettings(EXPECTED, CHANGES)).toEqual({ type });
  });
});

describe('the project settings and the marked steps of getting started', () => {
  function writerReading(data: unknown, error: { code: string; message: string } | null = null) {
    const eq = vi.fn();
    const builder = {
      select: () => builder,
      eq: (...args: Array<unknown>) => (eq(...args), builder),
      maybeSingle: async () => ({ data, error })
    };
    const writer = new SupabaseAdminWriter({
      fetch: vi.fn(),
      client: { from: () => builder },
      projectId: TEST_PROJECT_ID
    } as unknown as SupabaseAdapterConfig);
    return { writer, eq };
  }

  it('reads the settings of the project with its marks', async () => {
    const project = {
      name: 'Vote',
      open_for_voters: false,
      locales: null,
      default_locale: 'en',
      status: 'active',
      getting_started_done: ['languages', 'look']
    };
    const { writer, eq } = writerReading(project);
    expect(await writer.getProjectSettings()).toEqual({ type: 'success', project });
    expect(eq).toHaveBeenCalledWith('id', TEST_PROJECT_ID);
  });

  it.each([
    ['a failed read', null, { code: 'XX000', message: 'failed' }],
    ['a project that is not read', null, null]
  ])('answers %s as a failure', async (_, data, error) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { writer } = writerReading(data, error);
    expect(await writer.getProjectSettings()).toEqual({ type: 'failure' });
  });

  it('marks a step of the project, and takes the mark away', async () => {
    const { writer, rpc } = writerAnswering(null);
    expect(await writer.markGettingStartedStep('look', true)).toEqual({ type: 'saved' });
    expect(await writer.markGettingStartedStep('look', false)).toEqual({ type: 'saved' });
    expect(rpc.mock.calls).toEqual([
      ['mark_getting_started_step', { p_project_id: TEST_PROJECT_ID, p_step: 'look', p_done: true }],
      ['mark_getting_started_step', { p_project_id: TEST_PROJECT_ID, p_step: 'look', p_done: false }]
    ]);
  });

  it.each([
    ['42501', 'forbidden'],
    ['22023', 'invalid'],
    ['23514', 'invalid'],
    ['XX000', 'failure']
  ])('answers %s as %s', async (code, type) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { writer } = writerAnswering({ code });
    expect(await writer.markGettingStartedStep('look', true)).toEqual({ type });
  });
});
