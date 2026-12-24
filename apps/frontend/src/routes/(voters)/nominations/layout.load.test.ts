/**
 * The All nominations layout's availability check reads the settings merged as the application context merges them: the stored settings over the static and the build-time ones.
 */

import { describe, expect, it, vi } from 'vitest';

const getQuestionData = vi.fn(async () => ({ questions: [] }));
const getNominationData = vi.fn(async () => ({ nominations: [] }));

const createDataProvider = vi.fn();

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: (...args: Array<unknown>) => (
    createDataProvider(...args),
    {
      getQuestionData: (...args: Array<unknown>) => getQuestionData(...(args as [])),
      getNominationData: (...args: Array<unknown>) => getNominationData(...(args as []))
    }
  )
}));

/** The project the root load forwarded. */
const PROJECT = '00000000-0000-0000-0000-000000000001';

const { load } = await import('./+layout');

function runLoad(
  appSettingsData: unknown,
  { search = '', projectId = PROJECT }: { search?: string; projectId?: string | null } = {}
) {
  return load({
    fetch: (async () => new Response()) as typeof fetch,
    parent: async () => ({
      appSettingsData: Promise.resolve(appSettingsData),
      supabaseClient: {},
      projectId
    }),
    untrack: <TValue>(fn: () => TValue): TValue => fn(),
    url: new URL(`https://vaa.test/nominations${search}`)
  } as unknown as Parameters<typeof load>[0]);
}

describe('(voters)/nominations/+layout.ts', () => {
  it('serves the route when the stored settings hold no `entities` member', async () => {
    const result = await runLoad({});
    expect(result).toHaveProperty('nominationData');
    expect(getNominationData).toHaveBeenCalled();
  });

  it('builds its provider for the project the root load forwarded', async () => {
    createDataProvider.mockClear();
    await runLoad({});
    expect(createDataProvider).toHaveBeenCalledWith(expect.objectContaining({ projectId: PROJECT }));
  });

  it('answers 404 and builds nothing for a request that names no project', async () => {
    createDataProvider.mockClear();
    await expect(runLoad({}, { projectId: null })).rejects.toMatchObject({ status: 404 });
    expect(createDataProvider).not.toHaveBeenCalled();
  });

  it('redirects home when the stored settings turn All nominations off', async () => {
    await expect(runLoad({ entities: { showAllNominations: false } })).rejects.toMatchObject({ status: 307 });
  });

  it('carries the research parameters over the redirect home', async () => {
    await expect(
      runLoad({ entities: { showAllNominations: false } }, { search: '?testCondition=B&trackingId=r_1' })
    ).rejects.toMatchObject({ location: expect.stringMatching(/\?testCondition=B&trackingId=r_1$/) });
  });
});
