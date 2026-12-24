/**
 * The All nominations layout's availability check reads the settings merged as the application context merges them: the stored settings over the static and the build-time ones.
 */

import { describe, expect, it, vi } from 'vitest';

const getQuestionData = vi.fn(async () => ({ questions: [] }));
const getNominationData = vi.fn(async () => ({ nominations: [] }));

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getQuestionData: (...args: Array<unknown>) => getQuestionData(...(args as [])),
    getNominationData: (...args: Array<unknown>) => getNominationData(...(args as []))
  })
}));

const { load } = await import('./+layout');

function runLoad(appSettingsData: unknown, search = '') {
  return load({
    fetch: (async () => new Response()) as typeof fetch,
    parent: async () => ({
      appSettingsData: Promise.resolve(appSettingsData),
      supabaseClient: {}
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

  it('redirects home when the stored settings turn All nominations off', async () => {
    await expect(runLoad({ entities: { showAllNominations: false } })).rejects.toMatchObject({ status: 307 });
  });

  it('carries the research parameters over the redirect home', async () => {
    await expect(
      runLoad({ entities: { showAllNominations: false } }, '?testCondition=B&trackingId=r_1')
    ).rejects.toMatchObject({ location: expect.stringMatching(/\?testCondition=B&trackingId=r_1$/) });
  });
});
