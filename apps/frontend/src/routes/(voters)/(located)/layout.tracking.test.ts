/**
 * The `(located)` universal load must not depend on the URL.
 *
 * SvelteKit reruns a load whenever a `url` property it read TRACKED changes. This load deliberately `untrack`s its URL reads — it only needs the selection the address names and what it asks for. A single tracked `url.pathname` read makes it rerun on every results tab / entity-drawer navigation: it re-streams the question + nomination data, `+layout.svelte` flips `ready` to false, `<Loading/>` replaces the whole subtree for a frame, and everything remounts (intro redraw, scroll clamped to 0, list flicker).
 *
 * The load is driven DIRECTLY with a fake event whose `url` records every property read and whether it happened inside the provided `untrack`.
 *
 * Correctness invariants, each one a distinct way this file could hand back a false pass:
 * 1. The recording Proxy must actually record a tracked read. A trap that never pushes would make every assertion below `[] === []`. The control case at the foot of this file is the answer, and it is the reason the four positive cases mean anything.
 * 2. The `untrack` counter must actually suppress. A counter that never suppressed would make the positive cases fail rather than pass, so the positive cases cover that direction; the control additionally asserts that the read it makes INSIDE `untrack` is absent from the recorded set.
 * 3. The subject must be the REAL load. The positive cases import `load` from `./+layout`; the control deliberately does not (see its own docblock).
 */

import { describe, expect, it, vi } from 'vitest';
import { ROUTE } from '#lib/routes/index.ts';
import { recordingUrl } from '#lib/testing/loadTracking.testUtils.ts';
import { SELECTION_DEPENDENCY } from '#lib/voterFlow/selectionCookie.ts';
import { load } from './+layout';

vi.mock('#lib/i18n/index.ts', () => ({ t: (key: string) => key }));
vi.mock('#lib/api/dataProvider.ts', () => ({
  createSupabaseUniversalClient: () => ({}),
  createDataProvider: () => ({
    getQuestionData: () => Promise.resolve({}),
    getNominationData: () => Promise.resolve({})
  })
}));

describe('(located)/+layout.ts load dependency tracking', () => {
  it.each([
    // Bare results URL — the selection lives entirely in the search params.
    '/results?electionId=el-1&electionId=el-2&constituencyId=co-1',
    // Results URL carrying an election segment.
    '/results/el-1?electionId=el-1&constituencyId=co-1',
    // Full entity URL — the shape the drawer opens on.
    '/results/el-1/candidates/candidate/c-1?electionId=el-1&constituencyId=co-1',
    // A URL carrying persistent search params beyond the selection pair.
    '/results/el-1/organizations?electionId=el-1&constituencyId=co-1&nominationId=n-1'
  ])('reads no property of the address tracked (%s)', async (path) => {
    const { url, trackedReads, untrack } = recordingUrl(`http://localhost${path}`);
    const [electionTab, entityTab, entity, id] = url.pathname.split('/').slice(2);
    trackedReads.length = 0;
    /** An object whose reads are logged beside those of the URL, which one `untrack` suppresses alike. */
    function recorded<TObject extends object>(name: string, values: TObject): TObject {
      return new Proxy(values, {
        get(target, prop) {
          // Logged by the recording URL itself, unless it is inside `untrack`.
          const before = trackedReads.length;
          void url.href;
          if (trackedReads.length > before) trackedReads[before] = `${name}.${String(prop)}`;
          return Reflect.get(target, prop, target);
        }
      });
    }
    const depends = vi.fn();
    const result = await load({
      data: { supabaseCookies: [], projectId: '00000000-0000-0000-0000-000000000001' },
      depends,
      fetch,
      params: recorded('params', { electionTab, entityTab, entity, id }),
      route: recorded('route', { id: ROUTE.ResultEntity }),
      parent: () => Promise.reject(new Error('parent() must not be needed when the selection is in the URL')),
      untrack,
      url
    } as unknown as Parameters<typeof load>[0]);
    expect(trackedReads, 'a tracked url read makes SvelteKit rerun this load on every navigation').toEqual([]);
    expect(depends, 'the load reruns when the selection changes').toHaveBeenCalledExactlyOnceWith(SELECTION_DEPENDENCY);
    expect(result).toHaveProperty('questionData');
    expect(result).toHaveProperty('nominationData');
  });

  /**
   * Negative control: the four assertions above are only meaningful if the Proxy can catch a tracked read.
   *
   * The subject is a LOCAL load-shaped function that reads `url.pathname` OUTSIDE `untrack`. It deliberately does NOT import the real `load`: that would make this control a test of production code rather than of the instrument.
   *
   * NAMED LIMIT: this proves the INSTRUMENT works. It does NOT prove the real load was ever wrong; see spike 031 for that.
   */
  it('the recording Proxy catches a tracked url.pathname read (negative control)', () => {
    /** A tracked read of the address, kept local to this control. */
    function trackedAddress(url: URL, untrack: <TValue>(fn: () => TValue) => TValue): string {
      // An untracked read, exercised so the counter's suppression is covered as well as its recording.
      untrack(() => url.searchParams.get('electionId'));
      // Tracked.
      return url.pathname;
    }

    const { url, trackedReads, untrack } = recordingUrl('http://localhost/results/el-1?electionId=el-1');
    trackedAddress(url, untrack);

    expect(
      trackedReads,
      'the Proxy failed to record a tracked url.pathname read, so the four assertions above prove nothing'
    ).toEqual(expect.arrayContaining(['pathname']));
    expect(
      trackedReads,
      'the untrack counter failed to suppress a read inside it, so the four assertions above could pass for the wrong reason'
    ).not.toEqual(expect.arrayContaining(['searchParams']));
  });
});
