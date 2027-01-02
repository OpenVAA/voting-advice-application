/**
 * Load the data used by the located parts of the voter app, i.e. those requiring the elections and constituencies to be selected.
 *
 * The selection is the one kept for the visit, or what an address made earlier names, and what either leaves out where there is only one choice. While a step of the selection is still the voter's to take, the view controller leads to it (`leadToNeededStep`).
 *
 * TODO: Validate that the constituencies provided are applicable to the elections
 */

import { error } from '@sveltejs/kit';
import { createDataProvider, createSupabaseUniversalClient } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute, isVoterAppPath, researchParamsOf, selectionDataOf } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { leadToNeededStep } from '#lib/voterFlow/follow.ts';
import { chosenSelection, selectionOf } from '#lib/voterFlow/readFacts.ts';
import { carrySelection, keptSelectionOfLoad, selectionInForce } from '#lib/voterFlow/selectionCookie.ts';
import type { ReadSelection } from '#lib/voterFlow/readFacts.ts';

export async function load({ data, fetch, parent, untrack, url }) {
  const lang = getLocale();

  // Every read of the address is untracked, so that this load does not rerun on a navigation within the located views: a rerun streams the question and nomination data again and blanks the whole subtree through the layout's `ready` flag. Guarded by `layout.tracking.test.ts`.
  const { inForce, pathname, search, researchParams } = untrack(() => ({
    inForce: selectionInForce(url, keptSelectionOfLoad(data.voterSelection)),
    pathname: url.pathname,
    search: url.search,
    // Read after the navigation ends, so every redirect carries them.
    researchParams: researchParamsOf(url.searchParams)
  }));

  let selection: ReadSelection;
  const electionId = [...inForce.electionId];
  const constituencyId = [...inForce.constituencyId];
  if (electionId.length && constituencyId.length) {
    selection = chosenSelection(electionId, constituencyId);
  } else {
    const { appSettingsData, constituencyData, electionData } = await parent();
    // A temporary data root we use for implication
    const selectionData = selectionDataOf({
      appSettingsData: await appSettingsData,
      electionData: await electionData,
      constituencyData: await constituencyData
    });
    if (!selectionData) error(500, t('error.default'));
    selection = selectionOf({ ...selectionData, electionId, constituencyId });
    // Where the voter returns to after the step. Allowlisted to same-origin Voter App paths to prevent open redirects: anything else is dropped.
    const next = isVoterAppPath(pathname) ? { next: pathname + search } : {};
    leadToNeededStep(selection, (step) =>
      buildRoute({
        route: step === 'elections' ? 'Elections' : 'Constituencies',
        // The selection so far stays kept, so that the step builds on it.
        ...carrySelection(inForce),
        locale: lang,
        ...researchParams,
        ...next
      })
    );
  }
  const { electionId: electionIds, constituencyId: constituencyIds } = selection;

  // The client is built from this route's own server-load data, not taken from `await parent()`: `parent()` resolves only when the root load's four Supabase round-trips have finished, and these reads run in parallel with them. Waiting would also delay the question heading past `afterNavigate`'s single-`requestAnimationFrame` focus reset, which does not retry. See this route's `+layout.server.ts`.
  const supabaseClient = createSupabaseUniversalClient({ fetch, cookies: data.supabaseCookies });
  const dataProvider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(data.projectId) });
  return {
    // Both promises below are returned UNAWAITED on purpose: they stream, and SvelteKit resolves them after this load returns. That is safe under per-request instancing because the promise captures THIS request's own adapter, which nothing else can rebind; do not "fix" it by awaiting.
    questionData: dataProvider
      .getQuestionData({
        electionId: electionIds,
        locale: lang
      })
      .catch((e) => e),
    nominationData: dataProvider
      .getNominationData({
        electionId: electionIds,
        constituencyId: constituencyIds,
        locale: lang
      })
      .catch((e) => e)
  };
}
