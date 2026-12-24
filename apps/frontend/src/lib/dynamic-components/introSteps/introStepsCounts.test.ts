/**
 * When `introStepsCounts` reads the nomination counts for the list of steps, and that a failed read leaves the page without them.
 *
 * The tests call it directly with a mocked data provider whose `getNominationCounts` is a spy.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

const getNominationCounts = vi.fn<() => Promise<Array<NominationCount>>>();
/** Records the source each provider is created with. */
const createDataProvider = vi.fn<(source: unknown) => void>();

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: (source: unknown) => {
    createDataProvider(source);
    return { getNominationCounts: () => getNominationCounts() };
  },
  createSupabaseUniversalClient: vi.fn()
}));

const { introStepsCounts } = await import('./introStepsCounts');

const COUNTS: Array<NominationCount> = [
  { electionId: 'e1', constituencyId: 'c1', entityType: 'candidate', electionRound: 1, count: 2 }
];

/** Call `introStepsCounts` with the root data of a project that holds the given elections, for a page that shows the steps or not. */
function runCounts({
  elections = ['e1', 'e2'],
  showSteps = true,
  constituencyData = { groups: [{ id: 'g', constituencyIds: ['c1'] }], constituencies: [{ id: 'c1', name: 'C1' }] }
}: { elections?: Array<string>; showSteps?: boolean; constituencyData?: unknown } = {}) {
  return introStepsCounts({
    fetch: vi.fn(),
    parent: async () => ({
      appSettingsData: Promise.resolve({}),
      constituencyData: Promise.resolve(constituencyData),
      electionData: Promise.resolve(elections.map((id) => ({ id, name: id, constituencyGroupIds: ['g'] }))),
      projectId: 'P',
      supabaseClient: {}
    }),
    showSteps: () => showSteps
  } as unknown as Parameters<typeof introStepsCounts>[0]);
}

describe('introStepsCounts', () => {
  beforeEach(() => {
    getNominationCounts.mockReset().mockResolvedValue(COUNTS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the nomination counts when the steps are shown and there are several elections, read for the page's project", async () => {
    expect(await runCounts()).toEqual({ nominationCounts: COUNTS });
    expect(createDataProvider).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'P' }));
  });

  it.each([
    ['the steps are not shown', { showSteps: false }],
    ['there is a single election', { elections: ['e1'] }],
    ['the root data could not be read', { constituencyData: new Error('read failed') }]
  ])('reads no counts when %s', async (_, options) => {
    expect(await runCounts(options)).toEqual({});
    expect(getNominationCounts).not.toHaveBeenCalled();
  });

  it('returns no counts and logs the error when the read fails', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    getNominationCounts.mockRejectedValue(new Error('down'));
    expect(await runCounts()).toEqual({});
    expect(logged).toHaveBeenCalledTimes(1);
  });
});
