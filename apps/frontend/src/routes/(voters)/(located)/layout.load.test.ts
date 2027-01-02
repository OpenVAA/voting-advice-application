/**
 * The located voter layout's load: which step of the selection it has shown in place of the asked view, when it leads to another address, and what it reads.
 *
 * `parseParams` reduces a degenerate `?electionId=` to `[]`, and `getImpliedConstituencyIds` returns `[]` when it has no elections to imply from; neither counts as a selection.
 *
 * The tests drive `load` directly. Each case of a step first asserts that neither data read was issued, so a change that lets a selection through the guard fails on the read spies.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTE } from '#lib/routes/index.ts';
import {
  NO_SELECTION,
  readSelectionCookie,
  selectionInForce,
  writeSelectionCookie
} from '#lib/voterFlow/selectionCookie.ts';
import type { ConstituencyData, ConstituencyGroupData, ElectionData } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

const getQuestionData = vi.fn(async () => ({ questions: [] }));
const getNominationData = vi.fn(async () => ({ nominations: [] }));
const getNominationCounts = vi.fn<() => Promise<Array<NominationCount>>>(async () => []);

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getQuestionData: (...args: Array<unknown>) => getQuestionData(...(args as [])),
    getNominationData: (...args: Array<unknown>) => getNominationData(...(args as [])),
    getNominationCounts: () => getNominationCounts()
  }),
  createSupabaseUniversalClient: vi.fn()
}));

const { load } = await import('./+layout');

/** The constituencies provided with the elections: two in one group, so that neither is implied. */
const CONSTITUENCY_DATA: { groups: Array<ConstituencyGroupData>; constituencies: Array<ConstituencyData> } = {
  groups: [{ id: 'g12', constituencyIds: ['c1', 'c2'] }],
  constituencies: [
    { id: 'c1', name: 'Constituency 1' },
    { id: 'c2', name: 'Constituency 2' }
  ]
};

const ELECTIONS: Array<ElectionData> = ['e1', 'e2'].map((id) => ({ id, name: id, constituencyGroupIds: ['g12'] }));

/** The members every event has beside its address. */
const EVENT = {
  data: { supabaseCookies: [], projectId: '00000000-0000-0000-0000-000000000001' },
  depends: () => undefined,
  fetch: (async () => new Response()) as typeof fetch,
  params: {},
  route: { id: ROUTE.Results },
  untrack: <TValue>(fn: () => TValue): TValue => fn()
};

/** Call `load` at the results' address with the minimum SvelteKit surface it touches. */
function runLoad(search: string, electionData: Array<ElectionData> = ELECTIONS) {
  return load({
    ...EVENT,
    parent: async () => ({
      appSettingsData: Promise.resolve({}),
      constituencyData: Promise.resolve(CONSTITUENCY_DATA),
      electionData: Promise.resolve(electionData)
    }),
    url: new URL(`https://vaa.test/results${search}`)
  } as unknown as Parameters<typeof load>[0]);
}

/** Where `load` redirects to. Fails when it does not. */
async function redirectOf(promise: Promise<unknown>): Promise<URL> {
  const thrown = await promise.then(
    () => undefined,
    (e: unknown) => e as { status: number; location: string }
  );
  expect(thrown?.status).toBe(307);
  return new URL(thrown!.location, 'https://vaa.test');
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('(voters)/(located)/+layout.ts — a step of the selection in place of the view', () => {
  it.each(['', '?electionId=', '?constituencyId=', '?electionId=&constituencyId=', '?testCondition=B'])(
    'shows the elections at the asked address for %j, and reads no data of a selection',
    async (search) => {
      const loaded = await runLoad(search);
      expect(getQuestionData).not.toHaveBeenCalled();
      expect(getNominationData).not.toHaveBeenCalled();
      expect(loaded).toEqual({ step: 'elections', unavailableElectionIds: [], fewNominationTypesByElection: {} });
    }
  );

  it('shows the constituencies once the elections are chosen', async () => {
    expect(await runLoad('?electionId=e1')).toMatchObject({ step: 'constituencies' });
    expect(getQuestionData).not.toHaveBeenCalled();
  });

  it('shows the constituencies when there is one election only', async () => {
    expect(await runLoad('', [ELECTIONS[0]])).toMatchObject({ step: 'constituencies' });
  });
});

describe('(voters)/(located)/+layout.ts — leading to another address', () => {
  it('names the one election the nominations leave on offer, at the same address', async () => {
    getNominationCounts.mockResolvedValue([
      { electionId: 'e1', constituencyId: 'c1', entityType: 'candidate', electionRound: 1, count: 3 }
    ]);
    const { pathname, searchParams } = await redirectOf(runLoad('?testCondition=B&trackingId=r_1'));
    expect(pathname).toBe('/results');
    // In the browser the selection is kept in the cookie, and the address names none.
    expect(selectionInForce({ search: '' }, readSelectionCookie()).electionId).toEqual(['e1']);
    writeSelectionCookie(NO_SELECTION);
    expect(searchParams.get('testCondition')).toBe('B');
    expect(searchParams.get('trackingId')).toBe('r_1');
  });

  it("corrects the results' address to the only chosen election, and keeps its search", async () => {
    const { pathname, search } = await redirectOf(runLoad('?electionId=e1&constituencyId=c1'));
    expect(pathname).toBe('/results/e1');
    expect(search).toBe('?electionId=e1&constituencyId=c1');
    expect(getQuestionData).not.toHaveBeenCalled();
  });
});

describe('(voters)/(located)/+layout.ts — a full selection in the address', () => {
  it('is read once, without waiting for the root load', async () => {
    const parent = vi.fn(() => new Promise<never>(() => {}));
    const loaded = await load({
      ...EVENT,
      parent,
      url: new URL('https://vaa.test/results?electionId=e1&electionId=e2&constituencyId=c1')
    } as unknown as Parameters<typeof load>[0]);
    expect(loaded).toHaveProperty('questionData');
    expect(loaded).toHaveProperty('nominationData');
    expect(getQuestionData).toHaveBeenCalledTimes(1);
    expect(getNominationData).toHaveBeenCalledTimes(1);
    expect(parent).not.toHaveBeenCalled();
  });
});

describe("the located layout and the request's project", () => {
  it('the server load returns the project beside the cookies, and `null` for a request that names none', async () => {
    const { load: serverLoad } = await import('./+layout.server');
    function run(projectId: string | undefined) {
      return serverLoad({
        cookies: { getAll: () => [] },
        locals: { projectId }
      } as unknown as Parameters<typeof serverLoad>[0]);
    }

    await expect(run('00000000-0000-0000-0000-000000000001')).resolves.toEqual({
      supabaseCookies: [],
      projectId: '00000000-0000-0000-0000-000000000001',
      voterSelection: null
    });
    await expect(run(undefined)).resolves.toEqual({ supabaseCookies: [], projectId: null, voterSelection: null });
  });

  it('the universal load answers 404 for a request that names no project, and reads nothing', async () => {
    getQuestionData.mockClear();
    const thrown = await load({
      ...EVENT,
      data: { supabaseCookies: [], projectId: null },
      parent: () => Promise.reject(new Error('parent() is not needed when the selection is in the URL')),
      url: new URL('https://vaa.test/results?electionId=el-1&constituencyId=co-1')
    } as unknown as Parameters<typeof load>[0]).then(
      () => undefined,
      (e: unknown) => e
    );

    expect(thrown).toMatchObject({ status: 404 });
    expect(getQuestionData).not.toHaveBeenCalled();
  });
});
