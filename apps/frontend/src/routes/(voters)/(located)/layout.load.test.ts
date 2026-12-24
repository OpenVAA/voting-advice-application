/**
 * The located voter layout's election and constituency guard.
 *
 * An empty selection redirects to the selector instead of reading data. `parseParams` reduces a degenerate `?electionId=` to `[]`, and `getImpliedConstituencyIds` returns `[]` when it has no elections to imply from; neither counts as a selection.
 *
 * The tests drive `load` directly. Each case first asserts that neither data read was issued and then that the load redirected, so a change that lets a selection through the guard fails on the read spies.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConstituencyData, ConstituencyGroupData, ElectionData } from '@openvaa/data';

const env = vi.hoisted(() => ({ browser: false }));
vi.mock('$app/env', () => ({
  get browser() {
    return env.browser;
  }
}));

const getQuestionData = vi.fn(async () => ({ questions: [] }));
const getNominationData = vi.fn(async () => ({ nominations: [] }));

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getQuestionData: (...args: Array<unknown>) => getQuestionData(...(args as [])),
    getNominationData: (...args: Array<unknown>) => getNominationData(...(args as []))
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

/**
 * Call `load` with the minimum SvelteKit surface it touches.
 *
 * The parent data is empty unless elections are given: with no elections in the temporary `DataRoot`, neither id can be implied, so a correct guard has nowhere to go but the selector. That isolates the guard from the implication logic.
 */
function runLoad(search: string, electionData: Array<ElectionData> = []) {
  return load({
    data: { supabaseCookies: [], projectId: '00000000-0000-0000-0000-000000000001' },
    fetch: (async () => new Response()) as typeof fetch,
    parent: async () => ({
      appSettingsData: Promise.resolve({}),
      constituencyData: Promise.resolve(electionData.length ? CONSTITUENCY_DATA : { groups: [], constituencies: [] }),
      electionData: Promise.resolve(electionData)
    }),
    untrack: <TValue>(fn: () => TValue): TValue => fn(),
    url: new URL(`https://vaa.test/results${search}`)
  } as unknown as Parameters<typeof load>[0]);
}

/**
 * Settle `load`, returning the redirect it threw, or `undefined` when it resolved with data.
 *
 * `redirect()` throws a `Redirect`; `isRedirect` is not exported from the test surface, so match on the shape SvelteKit gives it.
 */
async function redirectOf(promise: Promise<unknown>): Promise<{ status: number; location: string } | undefined> {
  try {
    await promise;
  } catch (thrown) {
    const redirected = thrown as { status?: number; location?: string };
    if (typeof redirected?.status === 'number' && typeof redirected?.location === 'string') {
      return { status: redirected.status, location: redirected.location };
    }
    throw thrown;
  }
  return undefined;
}

describe('(voters)/(located)/+layout.ts — an empty id array is not a selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects a `?electionId=` URL to the election selector instead of reading with zero ids', async () => {
    const redirected = await redirectOf(runLoad('?electionId='));
    expect(getQuestionData).not.toHaveBeenCalled();
    expect(getNominationData).not.toHaveBeenCalled();
    expect(redirected?.status).toBe(307);
    expect(redirected?.location).toMatch(/elections/i);
  });

  it('redirects a `?constituencyId=` URL the same way', async () => {
    const redirected = await redirectOf(runLoad('?constituencyId='));
    expect(getQuestionData).not.toHaveBeenCalled();
    expect(getNominationData).not.toHaveBeenCalled();
    expect(redirected?.status).toBe(307);
  });

  it('redirects when both params are present but empty', async () => {
    const redirected = await redirectOf(runLoad('?electionId=&constituencyId='));
    expect(getQuestionData).not.toHaveBeenCalled();
    expect(getNominationData).not.toHaveBeenCalled();
    expect(redirected?.status).toBe(307);
  });

  it('redirects when neither param is present', async () => {
    const redirected = await redirectOf(runLoad(''));
    expect(getQuestionData).not.toHaveBeenCalled();
    expect(getNominationData).not.toHaveBeenCalled();
    expect(redirected?.status).toBe(307);
  });
});

describe('(voters)/(located)/+layout.ts — research parameters', () => {
  it.each([
    ['the elections', /elections/, []],
    ['the constituencies', /constituencies/, [{ id: 'e1', name: 'Election 1', constituencyGroupIds: ['g12'] }]]
  ])('are carried over the redirect to %s, beside `next`', async (_, target, elections) => {
    const redirected = await redirectOf(runLoad('?testCondition=B&trackingId=r_1', elections));
    const { pathname, searchParams } = new URL(redirected!.location, 'https://vaa.test');
    expect(pathname).toMatch(target);
    expect(searchParams.get('testCondition')).toBe('B');
    expect(searchParams.get('trackingId')).toBe('r_1');
    expect(searchParams.get('next')).toMatch(/^\/results/);
  });
});

describe('(voters)/(located)/+layout.ts — ids the application does not hold', () => {
  const parentData = {
    appSettingsData: Promise.resolve({}),
    electionData: Promise.resolve([{ id: 'el-1', name: 'Election', constituencyGroupIds: ['group'] }]),
    constituencyData: Promise.resolve({
      groups: [{ id: 'group', constituencyIds: ['co-1', 'co-2'] }],
      constituencies: [
        { id: 'co-1', name: 'One' },
        { id: 'co-2', name: 'Two' }
      ]
    })
  };

  function runWith(search: string, parent: () => Promise<unknown> = async () => parentData) {
    return load({
      data: { supabaseCookies: [], projectId: '00000000-0000-0000-0000-000000000001' },
      fetch: (async () => new Response()) as typeof fetch,
      parent,
      untrack: <TValue>(fn: () => TValue): TValue => fn(),
      url: new URL(`https://vaa.test/results${search}`)
    } as unknown as Parameters<typeof load>[0]);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    env.browser = false;
  });

  it.each([
    ['?constituencyId=old', '/results'],
    ['?electionId=old', '/results'],
    ['?electionId=old&constituencyId=old', '/results'],
    ['?electionId=el-1&constituencyId=old', '/results?electionId[0]=el-1']
  ])('redirects %s to the address without them', async (search, location) => {
    expect(await redirectOf(runWith(search))).toEqual({ status: 307, location });
  });

  it('reads the data once for a known selection', async () => {
    expect(await redirectOf(runWith('?electionId=el-1&constituencyId=co-1'))).toBeUndefined();
    expect(getQuestionData).toHaveBeenCalledTimes(1);
    expect(getNominationData).toHaveBeenCalledTimes(1);
  });

  it('starts the reads of a full selection before the root load has finished', async () => {
    let finishRoot!: () => void;
    const root = new Promise<unknown>((resolve) => (finishRoot = () => resolve(parentData)));
    const loading = runWith('?electionId=el-1&constituencyId=co-1', () => root);
    await Promise.resolve();
    expect(getQuestionData).toHaveBeenCalledTimes(1);
    finishRoot();
    await loading;
  });

  it('does not wait for the root load in the browser when the selection is in the URL', async () => {
    env.browser = true;
    const loading = runWith('?electionId=el-1&constituencyId=co-1', () => Promise.reject(new Error('not needed')));
    await expect(loading).resolves.toHaveProperty('questionData');
  });
});

describe("the located layout and the request's project", () => {
  it('the server load returns the project beside the cookies, and `null` for a request that names none', async () => {
    const { load: serverLoad } = await import('./+layout.server');
    function run(projectId: string | undefined) {
      return serverLoad({ cookies: { getAll: () => [] }, locals: { projectId } } as unknown as Parameters<
        typeof serverLoad
      >[0]);
    }

    await expect(run('00000000-0000-0000-0000-000000000001')).resolves.toEqual({
      supabaseCookies: [],
      projectId: '00000000-0000-0000-0000-000000000001'
    });
    await expect(run(undefined)).resolves.toEqual({ supabaseCookies: [], projectId: null });
  });

  it('the universal load answers 404 for a request that names no project, and reads nothing', async () => {
    getQuestionData.mockClear();
    const thrown = await load({
      data: { supabaseCookies: [], projectId: null },
      fetch: (async () => new Response()) as typeof fetch,
      parent: () => Promise.reject(new Error('parent() is not needed when the selection is in the URL')),
      untrack: <TValue>(fn: () => TValue): TValue => fn(),
      url: new URL('https://vaa.test/results?electionId=el-1&constituencyId=co-1')
    } as unknown as Parameters<typeof load>[0]).then(
      () => undefined,
      (e: unknown) => e
    );

    expect(thrown).toMatchObject({ status: 404 });
    expect(getQuestionData).not.toHaveBeenCalled();
  });
});
