/**
 * The constituency step's load: the redirects it keeps and the nomination counts it hands the page for the few-nominations warning.
 *
 * The tests drive `load` directly with a mocked data provider whose `getNominationCounts` is a spy.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_SELECTION, writeSelectionCookie } from '#lib/voterFlow/selectionCookie.ts';
import type { ConstituencyData, ConstituencyGroupData, ElectionData } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

const getNominationCounts = vi.fn<() => Promise<Array<NominationCount>>>(async () => []);
/** Records the source each provider is created with. */
const createDataProvider = vi.fn<(source: unknown) => void>();

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: (source: unknown) => {
    createDataProvider(source);
    return { getNominationCounts: () => getNominationCounts() };
  },
  createSupabaseUniversalClient: vi.fn()
}));

const { load } = await import('./+page');

/** Elections `e1` and `e2` are held in `c1` and `c2`; group `g1` holds `c1` alone. */
const ELECTIONS: Array<ElectionData> = ['e1', 'e2'].map((id) => ({
  id,
  name: `Election ${id}`,
  constituencyGroupIds: ['g12']
}));

const CONSTITUENCY_DATA: { groups: Array<ConstituencyGroupData>; constituencies: Array<ConstituencyData> } = {
  groups: [
    { id: 'g12', constituencyIds: ['c1', 'c2'] },
    { id: 'g1', constituencyIds: ['c1'] }
  ],
  constituencies: [
    { id: 'c1', name: 'Constituency 1' },
    { id: 'c2', name: 'Constituency 2' }
  ]
};

const COUNTS: Array<NominationCount> = [
  { electionId: 'e1', constituencyId: 'c1', entityType: 'candidate', electionRound: 1, count: 2 }
];

const FEW_ON_PICKER = { elections: { fewNominationsWarning: { thresholds: { candidate: 6 }, showIn: ['picker'] } } };

/**
 * Call `load` with the minimum SvelteKit surface it touches.
 */
function runLoad({
  elections = ELECTIONS,
  search = '?electionId=e1&electionId=e2',
  appSettings = {}
}: {
  elections?: Array<ElectionData>;
  search?: string;
  appSettings?: Record<string, unknown>;
} = {}) {
  return load({
    fetch: (async () => new Response()) as typeof fetch,
    params: {},
    parent: async () => ({
      appSettingsData: Promise.resolve(appSettings),
      constituencyData: Promise.resolve(CONSTITUENCY_DATA),
      electionData: Promise.resolve(elections),
      projectId: 'P',
      supabaseClient: {}
    }),
    route: { id: '/(voters)/constituencies' },
    url: new URL(`https://vaa.test/constituencies${search}`)
  } as unknown as Parameters<typeof load>[0]);
}

/**
 * Settle `load`: the redirect it threw, or the data it returned.
 */
async function outcomeOf(
  promise: Promise<unknown>
): Promise<{ redirect?: { status: number; location: string }; data?: unknown }> {
  try {
    return { data: await promise };
  } catch (thrown) {
    const redirected = thrown as { status?: number; location?: string };
    if (typeof redirected?.status === 'number' && typeof redirected?.location === 'string')
      return { redirect: { status: redirected.status, location: redirected.location } };
    throw thrown;
  }
}

describe('(voters)/constituencies/+page.ts — nomination counts for the few-nominations warning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeSelectionCookie(NO_SELECTION);
    getNominationCounts.mockImplementation(async () => COUNTS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads no counts while the warning is not shown on the picker', async () => {
    const { redirect, data } = await outcomeOf(runLoad());
    expect(redirect).toBeUndefined();
    expect(getNominationCounts).not.toHaveBeenCalled();
    expect(data).toEqual({ nominationCounts: undefined });
  });

  it('reads no counts when the warning is shown only in the results', async () => {
    await outcomeOf(
      runLoad({
        appSettings: { elections: { fewNominationsWarning: { thresholds: { candidate: 6 }, showIn: ['results'] } } }
      })
    );
    expect(getNominationCounts).not.toHaveBeenCalled();
  });

  it('returns the counts when the warning is shown on the picker', async () => {
    const { redirect, data } = await outcomeOf(runLoad({ appSettings: FEW_ON_PICKER }));
    expect(redirect).toBeUndefined();
    expect(getNominationCounts).toHaveBeenCalledTimes(1);
    expect(data).toEqual({ nominationCounts: COUNTS });
    expect(createDataProvider).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'P' }));
  });

  it('returns no counts and logs once when they cannot be read', async () => {
    getNominationCounts.mockRejectedValue(new Error('boom'));
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const { redirect, data } = await outcomeOf(runLoad({ appSettings: FEW_ON_PICKER }));
    expect(redirect).toBeUndefined();
    expect(data).toEqual({ nominationCounts: undefined });
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('keeps the redirect to the elections when no election is set nor implied', async () => {
    const { redirect } = await outcomeOf(runLoad({ search: '', appSettings: FEW_ON_PICKER }));
    expect(redirect?.status).toBe(307);
    expect(redirect?.location).toMatch(/elections/);
  });

  it('keeps the redirect to the questions when the constituency is implied', async () => {
    const { redirect } = await outcomeOf(
      runLoad({
        elections: [{ id: 'e1', name: 'Election e1', constituencyGroupIds: ['g1'] }],
        search: '?electionId=e1',
        appSettings: FEW_ON_PICKER
      })
    );
    expect(redirect?.status).toBe(307);
    expect(redirect?.location).toMatch(/questions/);
  });

  it.each([
    ['the elections', /elections/, ELECTIONS, ''],
    ['the questions', /questions/, [{ id: 'e1', name: 'Election e1', constituencyGroupIds: ['g1'] }], '&electionId=e1']
  ])('carries the research parameters over the redirect to %s', async (_, target, elections, search) => {
    const { redirect } = await outcomeOf(runLoad({ elections, search: `?testCondition=B&trackingId=r_1${search}` }));
    expect(redirect?.location).toMatch(target);
    const { searchParams } = new URL(redirect!.location, 'https://vaa.test');
    expect(searchParams.get('testCondition')).toBe('B');
    expect(searchParams.get('trackingId')).toBe('r_1');
  });
});
