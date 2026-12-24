/**
 * The load of `(voters)/intro/+page.ts` follows its own setting, `intro.showSteps`. When the counts are read otherwise is tested in `introStepsCounts.test.ts`.
 *
 * The tests drive `load` directly with a mocked data provider whose `getNominationCounts` is a spy.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

const getNominationCounts = vi.fn<() => Promise<Array<NominationCount>>>();

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({ getNominationCounts: () => getNominationCounts() }),
  createSupabaseUniversalClient: vi.fn()
}));

const { load } = await import('./+page');

const COUNTS: Array<NominationCount> = [
  { electionId: 'e1', constituencyId: 'c1', entityType: 'candidate', electionRound: 1, count: 2 }
];

/** Call `load` with the root data of a project that holds two elections, with the page's own setting as given and the other page's setting the opposite. It is handed no `url`, `params` or `route`, so a load that read one would fail. */
function runLoad(showSteps: boolean) {
  return load({
    fetch: vi.fn(),
    parent: async () => ({
      appSettingsData: Promise.resolve({ intro: { showSteps }, frontPage: { showSteps: !showSteps } }),
      constituencyData: Promise.resolve({
        groups: [{ id: 'g', constituencyIds: ['c1'] }],
        constituencies: [{ id: 'c1', name: 'C1' }]
      }),
      electionData: Promise.resolve(['e1', 'e2'].map((id) => ({ id, name: id, constituencyGroupIds: ['g'] }))),
      projectId: 'P',
      supabaseClient: {}
    })
  } as unknown as Parameters<typeof load>[0]);
}

describe('(voters)/intro/+page.ts', () => {
  beforeEach(() => {
    getNominationCounts.mockReset().mockResolvedValue(COUNTS);
  });

  it('returns the nomination counts while `intro.showSteps` is on', async () => {
    expect(await runLoad(true)).toEqual({ nominationCounts: COUNTS });
  });

  it('reads no counts while `intro.showSteps` is off', async () => {
    expect(await runLoad(false)).toEqual({});
    expect(getNominationCounts).not.toHaveBeenCalled();
  });
});
