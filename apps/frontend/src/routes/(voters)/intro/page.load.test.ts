/**
 * The load of `(voters)/intro/+page.ts`: when it reads the nomination counts for the list of steps, and that a failed read leaves the page without them.
 *
 * The tests drive `load` directly with a mocked data provider whose `getNominationCounts` is a spy.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

/** Call `load` with the root data of a project that holds the given elections. It is handed no `url`, `params` or `route`, so a load that read one would fail. */
function runLoad({
  elections = ['e1', 'e2'],
  showSteps = true,
  constituencyData = { groups: [{ id: 'g', constituencyIds: ['c1'] }], constituencies: [{ id: 'c1', name: 'C1' }] }
}: { elections?: Array<string>; showSteps?: boolean; constituencyData?: unknown } = {}) {
  return load({
    fetch: vi.fn(),
    parent: async () => ({
      appSettingsData: Promise.resolve({ intro: { showSteps } }),
      constituencyData: Promise.resolve(constituencyData),
      electionData: Promise.resolve(elections.map((id) => ({ id, name: id, constituencyGroupIds: ['g'] }))),
      supabaseClient: {}
    })
  } as unknown as Parameters<typeof load>[0]);
}

describe('(voters)/intro/+page.ts', () => {
  beforeEach(() => {
    getNominationCounts.mockReset().mockResolvedValue(COUNTS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the nomination counts when the steps are shown and there are several elections', async () => {
    expect(await runLoad()).toEqual({ nominationCounts: COUNTS });
  });

  it.each([
    ['the steps are not shown', { showSteps: false }],
    ['there is a single election', { elections: ['e1'] }],
    ['the root data could not be read', { constituencyData: new Error('read failed') }]
  ])('reads no counts when %s', async (_, options) => {
    expect(await runLoad(options)).toEqual({});
    expect(getNominationCounts).not.toHaveBeenCalled();
  });

  it('returns no counts and logs the error when the read fails', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    getNominationCounts.mockRejectedValue(new Error('down'));
    expect(await runLoad()).toEqual({});
    expect(logged).toHaveBeenCalledTimes(1);
  });
});
