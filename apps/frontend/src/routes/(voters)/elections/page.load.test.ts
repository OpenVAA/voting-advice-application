/**
 * The election step's load: which elections it offers by their nominations, where it sends the voter and the notes it hands the page.
 *
 * The tests drive `load` directly with a mocked data provider whose `getNominationCounts` is a spy.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConstituencyData, ConstituencyGroupData, ElectionData } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

const getNominationCounts = vi.fn<() => Promise<Array<NominationCount>>>(async () => []);

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getNominationCounts: () => getNominationCounts()
  }),
  createSupabaseUniversalClient: vi.fn()
}));

const { load } = await import('./+page');

/** Elections `e1`, `e2` and `e3` are held in `c1` and `c2`. */
function electionsOf(...ids: Array<string>): Array<ElectionData> {
  return ids.map((id) => ({ id, name: `Election ${id}`, constituencyGroupIds: ['g12'] }));
}

const CONSTITUENCY_DATA: { groups: Array<ConstituencyGroupData>; constituencies: Array<ConstituencyData> } = {
  groups: [{ id: 'g12', constituencyIds: ['c1', 'c2'] }],
  constituencies: [
    { id: 'c1', name: 'Constituency 1' },
    { id: 'c2', name: 'Constituency 2' }
  ]
};

/** A candidate count of an election in a constituency, round 1. */
function candidates(electionId: string, constituencyId: string, count: number): NominationCount {
  return { electionId, constituencyId, entityType: 'candidate', electionRound: 1, count };
}

/**
 * Call `load` with the minimum SvelteKit surface it touches.
 */
function runLoad({
  elections,
  search = '',
  appSettings = {}
}: {
  elections: Array<ElectionData>;
  search?: string;
  appSettings?: Record<string, unknown>;
}) {
  return load({
    fetch: (async () => new Response()) as typeof fetch,
    params: {},
    parent: async () => ({
      appSettingsData: Promise.resolve(appSettings),
      constituencyData: Promise.resolve(CONSTITUENCY_DATA),
      electionData: Promise.resolve(elections),
      supabaseClient: {}
    }),
    route: { id: '/(voters)/elections' },
    url: new URL(`https://vaa.test/elections${search}`)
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

/** The election ids of a redirect target's search. */
function electionIdsOf(location: string): Array<string> {
  return new URL(location, 'https://vaa.test').searchParams.getAll('electionId');
}

const CONSTITUENCY_FIRST = { elections: { startFromConstituencyGroup: 'g12' } };

describe('(voters)/elections/+page.ts — elections on offer by nominations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getNominationCounts.mockImplementation(async () => []);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the picker with nothing disabled when every election has nominations', async () => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3), candidates('e2', 'c2', 3)]);
    const { redirect, data } = await outcomeOf(runLoad({ elections: electionsOf('e1', 'e2') }));
    expect(redirect).toBeUndefined();
    expect(data).toEqual({ unavailableElectionIds: [], fewNominationTypesByElection: {} });
  });

  it('lists an election with no nominations as unavailable', async () => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3), candidates('e3', 'c2', 3)]);
    const { redirect, data } = await outcomeOf(runLoad({ elections: electionsOf('e1', 'e2', 'e3') }));
    expect(redirect).toBeUndefined();
    expect(data).toEqual({ unavailableElectionIds: ['e2'], fewNominationTypesByElection: {} });
  });

  it('skips the picker when exactly one election has nominations', async () => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3)]);
    const { redirect } = await outcomeOf(runLoad({ elections: electionsOf('e1', 'e2') }));
    expect(redirect?.status).toBe(307);
    expect(redirect?.location).toMatch(/constituencies/);
    expect(electionIdsOf(redirect!.location)).toEqual(['e1']);
  });

  it('forwards `next` when it skips the picker', async () => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3)]);
    const { redirect } = await outcomeOf(
      runLoad({ elections: electionsOf('e1', 'e2'), search: `?next=${encodeURIComponent('/results')}` })
    );
    expect(new URL(redirect!.location, 'https://vaa.test').searchParams.get('next')).toBe('/results');
  });

  it('names the only election with nominations when the constituency comes first', async () => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3)]);
    const { redirect } = await outcomeOf(
      runLoad({ elections: electionsOf('e1', 'e2'), search: '?constituencyId=c1', appSettings: CONSTITUENCY_FIRST })
    );
    expect(redirect?.location).toMatch(/questions/);
    expect(electionIdsOf(redirect!.location)).toEqual(['e1']);
  });

  it('keeps the redirect for a single election and reads no counts', async () => {
    const { redirect } = await outcomeOf(runLoad({ elections: electionsOf('e1') }));
    expect(getNominationCounts).not.toHaveBeenCalled();
    expect(redirect?.location).toMatch(/constituencies/);
    expect(electionIdsOf(redirect!.location)).toEqual(['e1']);
  });

  it('offers every election and logs once when the counts cannot be read', async () => {
    getNominationCounts.mockRejectedValue(new Error('boom'));
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const { redirect, data } = await outcomeOf(runLoad({ elections: electionsOf('e1', 'e2') }));
    expect(redirect).toBeUndefined();
    expect(data).toEqual({ unavailableElectionIds: [], fewNominationTypesByElection: {} });
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('offers every election when none has nominations', async () => {
    const { redirect, data } = await outcomeOf(runLoad({ elections: electionsOf('e1', 'e2') }));
    expect(redirect).toBeUndefined();
    expect(data).toEqual({ unavailableElectionIds: [], fewNominationTypesByElection: {} });
  });

  describe('the few-nominations note', () => {
    const fewOnPicker = { elections: { fewNominationsWarning: { thresholds: { candidate: 6 }, showIn: ['picker'] } } };

    it('is returned for an election whose constituency is known', async () => {
      getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 2), candidates('e2', 'c1', 8)]);
      const { data } = await outcomeOf(
        runLoad({
          elections: electionsOf('e1', 'e2'),
          search: '?constituencyId=c1',
          appSettings: { elections: { ...CONSTITUENCY_FIRST.elections, ...fewOnPicker.elections } }
        })
      );
      expect(data).toEqual({ unavailableElectionIds: [], fewNominationTypesByElection: { e1: ['candidate'] } });
    });

    it('is not returned while the constituency is not known', async () => {
      getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 2), candidates('e2', 'c1', 8)]);
      const { data } = await outcomeOf(runLoad({ elections: electionsOf('e1', 'e2'), appSettings: fewOnPicker }));
      expect(data).toEqual({ unavailableElectionIds: [], fewNominationTypesByElection: {} });
    });

    it('is not returned when the warning is not shown on the picker', async () => {
      getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 2), candidates('e2', 'c1', 8)]);
      const { data } = await outcomeOf(
        runLoad({
          elections: electionsOf('e1', 'e2'),
          search: '?constituencyId=c1',
          appSettings: {
            elections: {
              ...CONSTITUENCY_FIRST.elections,
              fewNominationsWarning: { thresholds: { candidate: 6 }, showIn: ['results'] }
            }
          }
        })
      );
      expect(data).toEqual({ unavailableElectionIds: [], fewNominationTypesByElection: {} });
    });
  });
});
