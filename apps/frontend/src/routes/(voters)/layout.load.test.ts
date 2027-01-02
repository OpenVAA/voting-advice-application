/**
 * The Voter App layout's check of the election and constituency ids in the address.
 *
 * The tests drive `load` directly with a `url` and `params` that record their tracked reads.
 */

import { describe, expect, it, vi } from 'vitest';
import { recordingParams, recordingUrl } from '#lib/testing/loadTracking.testUtils.ts';
import { load } from './+layout';

const ROOT_DATA = {
  appSettingsData: {},
  electionData: [
    { id: 'el-1', name: 'Election 1', constituencyGroupIds: ['group'] },
    { id: 'el-2', name: 'Election 2', constituencyGroupIds: ['group'] }
  ],
  constituencyData: {
    groups: [{ id: 'group', constituencyIds: ['co-1', 'co-2'] }],
    constituencies: [
      { id: 'co-1', name: 'One' },
      { id: 'co-2', name: 'Two' }
    ]
  }
};

/** The root load's data of a closed project, which answers an anonymous visitor no elections. */
const CLOSED_ROOT_DATA = {
  appSettingsData: { projectClosed: true },
  electionData: [],
  constituencyData: { groups: [], constituencies: [] }
};

/**
 * Call `load` for an address and settle it.
 *
 * @returns The redirect it threw, if any, its tracked reads of the URL and of the route params, and the spy of `parent`.
 */
async function runLoad(
  address: string,
  { rootData = ROOT_DATA, params = {} }: { rootData?: Record<string, unknown>; params?: Record<string, string> } = {}
) {
  const { url, trackedReads, untrack: untrackUrl } = recordingUrl(`https://vaa.test${address}`);
  const { params: recordedParams, paramReads } = recordingParams(params);
  // Forget the param reads made inside `untrack`, so that only the tracked ones are left.
  function untrack<TValue>(fn: () => TValue): TValue {
    const tracked = paramReads.length;
    const value = untrackUrl(fn);
    paramReads.length = tracked;
    return value;
  }
  const parent = vi.fn(async () => rootData);
  let redirected: { status: number; location: string } | undefined;
  try {
    await load({
      data: { voterSelection: null },
      params: recordedParams,
      parent,
      untrack,
      url
    } as unknown as Parameters<typeof load>[0]);
  } catch (thrown) {
    const { status, location } = thrown as { status?: number; location?: string };
    if (typeof status !== 'number' || typeof location !== 'string') throw thrown;
    redirected = { status, location };
  }
  return { redirected, trackedReads, paramReads, parent };
}

describe('(voters)/+layout.ts — ids the application does not hold', () => {
  it.each([
    ['/results?constituencyId=old', '/results'],
    ['/results?electionId=old', '/results'],
    ['/results?electionId=old&constituencyId=old', '/results'],
    ['/results?electionId=el-1&constituencyId=old', '/results?electionId[0]=el-1'],
    ['/elections?electionId=old&testCondition=B', '/elections?testCondition=B'],
    ['/constituencies?electionId=old&testCondition=B', '/constituencies?testCondition=B'],
    ['/intro?electionId=old', '/intro']
  ])('redirects %s to %s', async (address, location) => {
    const { redirected } = await runLoad(address);
    expect(redirected).toEqual({ status: 307, location });
  });

  it('leaves an address whose ids are known', async () => {
    const { redirected } = await runLoad('/results?electionId=el-1&constituencyId=co-1');
    expect(redirected).toBeUndefined();
  });

  it.each([
    ['/results/old?electionId=old&constituencyId=co-1', '/results?constituencyId[0]=co-1'],
    ['/results/old/candidates', '/results'],
    ['/sv/results/old/candidates', '/sv/results']
  ])('redirects a results path that names an unknown election, %s to %s', async (address, location) => {
    const { redirected } = await runLoad(address, { params: { electionTab: 'old' } });
    expect(redirected).toEqual({ status: 307, location });
  });

  it.each(['el-1', 'candidates'])('leaves a results path whose segment is known (%s)', async (electionTab) => {
    const { redirected } = await runLoad(`/results/${electionTab}`, { params: { electionTab } });
    expect(redirected).toBeUndefined();
  });

  it.each(['/', '/results?electionId=&constituencyId=', '/elections?testCondition=B'])(
    'does not wait for the root load for an address with no ids (%s)',
    async (address) => {
      const { redirected, parent } = await runLoad(address);
      expect(redirected).toBeUndefined();
      expect(parent).not.toHaveBeenCalled();
    }
  );

  it('leaves the address when a read of the root load failed', async () => {
    const { redirected } = await runLoad('/results?electionId=old', {
      rootData: { ...ROOT_DATA, electionData: new Error('boom') }
    });
    expect(redirected).toBeUndefined();
  });
});

describe('(voters)/+layout.ts — a closed project', () => {
  it('keeps an address that gives both ids', async () => {
    const { redirected } = await runLoad('/results?electionId=el-1&constituencyId=co-1', {
      rootData: CLOSED_ROOT_DATA
    });
    expect(redirected).toBeUndefined();
  });

  it('keeps a results path that names an election', async () => {
    const { redirected } = await runLoad('/results/el-1', {
      rootData: CLOSED_ROOT_DATA,
      params: { electionTab: 'el-1' }
    });
    expect(redirected).toBeUndefined();
  });

  it.each(['electionId=el-1', 'constituencyId=co-1', 'electionId=&constituencyId=co-1'])(
    'redirects an address that gives one id (%s)',
    async (search) => {
      const { redirected } = await runLoad(`/results?${search}`, { rootData: CLOSED_ROOT_DATA });
      expect(redirected).toEqual({ status: 307, location: '/results' });
    }
  );
});

describe('(voters)/+layout.ts — load dependency tracking', () => {
  // `layout.tracking.test.ts` of the located layout holds the control case of the recording URL.
  it.each<[string, Record<string, string>]>([
    ['/', {}],
    ['/results/el-1/candidates/candidate/c-1?electionId=el-1&constituencyId=co-1', { electionTab: 'el-1' }],
    ['/results/old/candidates', { electionTab: 'old' }],
    ['/results?electionId=old&constituencyId=old', {}]
  ])('reads no URL property or route param tracked (%s)', async (address, params) => {
    const { trackedReads, paramReads } = await runLoad(address, { params });
    expect(trackedReads, 'a tracked url read makes SvelteKit rerun this load on every navigation').toEqual([]);
    expect(paramReads, 'a tracked param read makes SvelteKit rerun this load when the election tab changes').toEqual(
      []
    );
  });
});
