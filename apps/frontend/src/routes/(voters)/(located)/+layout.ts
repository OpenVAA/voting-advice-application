/**
 * Check whether we have the necessary electionId and constituencyId parameters or if we can imply them:
 * 1. If they name an election or a constituency the application does not hold, redirect to the same address without it.
 * 2. If we don't have them, redirect to the necessary selection page.
 * 3. If we do, download the question and nomination data.
 *
 * Load the data used by the located parts of the voter app, i.e. those requiring the elections and constituencies to be selected.
 *
 * TODO: Validate that the constituencies provided are applicable to the elections
 */

import { error, redirect } from '@sveltejs/kit';
import { createDataProvider, createSupabaseUniversalClient } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import {
  addressWithoutUnknownIds,
  buildRoute,
  getImpliedConstituencyIds,
  getImpliedElectionIds,
  isVoterAppPath,
  parseParams,
  researchParamsOf,
  selectionDataOf
} from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { browser } from '$app/env';
import type { Id } from '@openvaa/core';
import type { DataRoot } from '@openvaa/data';

/**
 * Whether an id parameter names an actual selection.
 *
 * An EMPTY ARRAY is not a selection, and a bare truthiness test says it is. Both producers of these values emit one: `parseParams` filters empty values out of an array param, so the degenerate `?electionId=` yields `[]`, and `getImpliedConstituencyIds` returns `[]` rather than `undefined` when it is handed no elections to imply from. Either one used to satisfy `if (!electionId)`, skip the redirect, and reach the adapter as a present-but-empty filter — which fanned out to zero RPC calls and produced a blank voter app with no error, no redirect and no log line. The predicate is used at all three guards so neither producer can reopen the hole.
 *
 * @param value - A parsed or implied id parameter.
 * @returns `true` when the value names at least one id.
 */
function hasSelection(value: Id | Array<Id> | undefined): value is Id | Array<Id> {
  return value != null && (!Array.isArray(value) || value.length > 0);
}

export async function load({ data, fetch, parent, untrack, url }) {
  const lang = getLocale();
  let electionId: Id | Array<Id> | undefined;
  let constituencyId: Id | Array<Id> | undefined;

  // We need to be careful to not rerun the load function unnecessarily
  untrack(() => ({ electionId, constituencyId } = parseParams({ url })));

  // The `next=` redirect target is allowlisted to same-origin Voter App paths to prevent open redirects; anything else is dropped and the redirect goes to the selector without it.
  // The path + search are read untracked too: they only feed the redirect target. Read tracked, they defeat the `untrack` above — every results tab / drawer navigation reruns this load, re-streams the question + nomination data and blanks the whole subtree via `+layout.svelte`'s `ready` flag (see spike 031). Guarded by `layout.tracking.test.ts`.
  const { pathname, search, researchParams } = untrack(() => ({
    pathname: url.pathname,
    search: url.search,
    // Read after the navigation ends, so every redirect carries them.
    researchParams: researchParamsOf(url.searchParams)
  }));
  const nextKv = isVoterAppPath(pathname) ? `next=${encodeURIComponent(pathname + search)}` : '';
  /**
   * Append `next=…` to a redirect target with the correct separator. `buildRoute` may emit a base URL that already carries `?electionId=…` (Constituencies branch below), in which case the next-param must join with `&`, not `?`. Concatenating a leading-`?` next directly produced `…?electionId=…?next=…` — a malformed URL that SvelteKit's URL parser 500s on (test 3 reproducer).
   */
  function withNext(base: string): string {
    return nextKv ? `${base}${base.includes('?') ? '&' : '?'}${nextKv}` : base;
  }

  if (hasSelection(electionId) && hasSelection(constituencyId)) {
    const locatedData = readLocatedData({ electionId, constituencyId });
    // An address opened directly may hold ids of another application, such as an old link's. They are checked on the server, where the page waits for the root load in any case, and beside the reads, which have started. In the browser the selection comes from the application's own pages and `parent()` would delay the page.
    if (!browser) {
      const selectionData = await readSelectionData();
      if (selectionData) redirectFromUnknownIds(selectionData.dataRoot);
    }
    return locatedData;
  }

  // Try to imply ids if not provided
  const selectionData = await readSelectionData();
  if (!selectionData) error(500, t('error.default'));
  const { appSettings, dataRoot } = selectionData;
  redirectFromUnknownIds(dataRoot);
  if (!hasSelection(electionId)) {
    electionId = getImpliedElectionIds({
      appSettings,
      dataRoot,
      selectedConstituencyIds: hasSelection(constituencyId) ? [constituencyId].flat() : undefined
    });
    if (!hasSelection(electionId)) {
      redirect(
        307,
        withNext(
          buildRoute({
            route: 'Elections',
            locale: lang,
            ...researchParams
          })
        )
      );
    }
  }

  if (!hasSelection(constituencyId)) {
    constituencyId = getImpliedConstituencyIds({
      dataRoot,
      selectedElectionIds: [electionId].flat()
    });
    if (!hasSelection(constituencyId)) {
      redirect(
        307,
        withNext(
          buildRoute({
            route: 'Constituencies',
            electionId,
            locale: lang,
            ...researchParams
          })
        )
      );
    }
  }

  return readLocatedData({ electionId, constituencyId });

  /**
   * The settings, elections and constituencies of the root load, as a temporary data root the selection is decided from.
   */
  async function readSelectionData() {
    const { appSettingsData, constituencyData, electionData } = await parent();
    return selectionDataOf({
      appSettingsData: await appSettingsData,
      electionData: await electionData,
      constituencyData: await constituencyData
    });
  }

  /**
   * Redirect to the address without its unknown election and constituency ids, when it holds any.
   */
  function redirectFromUnknownIds(dataRoot: DataRoot): void {
    const known = addressWithoutUnknownIds({ dataRoot, pathname, search });
    if (known) redirect(307, known);
  }

  /**
   * Start reading the question and nomination data of the selection.
   */
  function readLocatedData({
    electionId,
    constituencyId
  }: {
    electionId: Id | Array<Id>;
    constituencyId: Id | Array<Id>;
  }) {
    // The client is built from this route's OWN server-load data rather than taken from `await parent()` on purpose: `parent()` does not resolve until the root load's four Supabase round-trips have finished, and the two calls below used to run in parallel with them. Blocking them behind the root measurably broke `afterNavigate`'s single-`requestAnimationFrame` focus reset, which finds no question heading yet and never retries. See this route's `+layout.server.ts` for the full reasoning and for the cost the operator accepted.
    const supabaseClient = createSupabaseUniversalClient({ fetch, cookies: data.supabaseCookies });
    const dataProvider = createDataProvider({
      fetch,
      client: supabaseClient,
      projectId: projectOfLoad(data.projectId)
    });
    return {
      // Both promises below are returned UNAWAITED on purpose: they stream, and SvelteKit resolves them after this load returns. That is safe under per-request instancing because the promise captures THIS request's own adapter, which nothing else can rebind; do not "fix" it by awaiting.
      questionData: dataProvider
        .getQuestionData({
          electionId,
          locale: lang
        })
        .catch((e) => e),
      nominationData: dataProvider
        .getNominationData({
          electionId,
          constituencyId,
          locale: lang
        })
        .catch((e) => e)
    };
  }
}
