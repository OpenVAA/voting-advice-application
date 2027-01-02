/**
 * The election step's load: which elections it offers by their nominations, where it sends the voter and the notes it hands the page.
 *
 * The tests drive `load` directly with a mocked data provider whose `getNominationCounts` is a spy.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NO_SELECTION,
  readSelectionCookie,
  selectionInForce,
  writeSelectionCookie
} from '#lib/voterFlow/selectionCookie.ts';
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

/** Elections `e1`, `e2` and `e3` are held in `c1` and `c2`. */
function electionsOf(...ids: Array<string>): Array<ElectionData> {
  return ids.map((id) => ({ id, name: `Election ${id}`, constituencyGroupIds: ['g12'] }));
}

/** An election held only in `c3`. */
const ELECTION_ELSEWHERE: ElectionData = { id: 'e9', name: 'Election e9', constituencyGroupIds: ['g3'] };

const CONSTITUENCY_DATA: { groups: Array<ConstituencyGroupData>; constituencies: Array<ConstituencyData> } = {
  groups: [
    { id: 'g12', constituencyIds: ['c1', 'c2'] },
    { id: 'g3', constituencyIds: ['c3'] }
  ],
  constituencies: [
    { id: 'c1', name: 'Constituency 1' },
    { id: 'c2', name: 'Constituency 2' },
    { id: 'c3', name: 'Constituency 3' }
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
      projectId: 'P',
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

/** The election ids that the load kept for the visit. */
function keptElectionIds(): ReadonlyArray<string> {
  return selectionInForce({ search: '' }, readSelectionCookie()).electionId;
}

const CONSTITUENCY_FIRST = { elections: { startFromConstituencyGroup: 'g12' } };

describe('(voters)/elections/+page.ts — elections on offer by nominations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeSelectionCookie(NO_SELECTION);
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
    expect(createDataProvider).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'P' }));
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
    expect(keptElectionIds()).toEqual(['e1']);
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
    expect(keptElectionIds()).toEqual(['e1']);
  });

  it('names only the elections held in the chosen constituency when the selection is disallowed', async () => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3), candidates('e9', 'c3', 3)]);
    const { redirect } = await outcomeOf(
      runLoad({
        elections: [...electionsOf('e1', 'e2'), ELECTION_ELSEWHERE],
        search: '?constituencyId=c1',
        appSettings: { elections: { ...CONSTITUENCY_FIRST.elections, disallowSelection: true } }
      })
    );
    expect(redirect?.location).toMatch(/questions/);
    expect(keptElectionIds()).toEqual(['e1']);
  });

  it.each([
    ['the constituencies', /constituencies/, '', {}],
    ['the questions', /questions/, '&constituencyId=c1', CONSTITUENCY_FIRST]
  ])('carries the research parameters over the redirect to %s', async (_, target, search, appSettings) => {
    getNominationCounts.mockResolvedValue([candidates('e1', 'c1', 3)]);
    const { redirect } = await outcomeOf(
      runLoad({
        elections: electionsOf('e1', 'e2'),
        search: `?testCondition=B&trackingId=r_1${search}`,
        appSettings
      })
    );
    expect(redirect?.location).toMatch(target);
    const { searchParams } = new URL(redirect!.location, 'https://vaa.test');
    expect(searchParams.get('testCondition')).toBe('B');
    expect(searchParams.get('trackingId')).toBe('r_1');
  });

  it('keeps the redirect for a single election and reads no counts', async () => {
    const { redirect } = await outcomeOf(runLoad({ elections: electionsOf('e1') }));
    expect(getNominationCounts).not.toHaveBeenCalled();
    expect(redirect?.location).toMatch(/constituencies/);
    expect(keptElectionIds()).toEqual(['e1']);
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
    expect(createDataProvider).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'P' }));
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
