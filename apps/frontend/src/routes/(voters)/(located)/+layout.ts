/**
 * Load the data used by the located parts of the voter app, i.e. those requiring the elections and constituencies to be selected.
 *
 * The selection is the one kept for the visit, or what an address made earlier names, and what either leaves out where there is only one choice. While a step of the selection is still the voter's to take, the step is shown in place of the asked view, and this load reads what the step is drawn from instead. It reruns when the voter's selection changes (`SELECTION_DEPENDENCY`).
 *
 * TODO: Validate that the constituencies provided are applicable to the elections
 */

import { error, redirect } from '@sveltejs/kit';
import { createDataProvider, createSupabaseUniversalClient } from '#lib/api/dataProvider.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute, selectionDataOf } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import { intentOfRoute, routeOfIntent } from '#lib/voterFlow/address.ts';
import { leadToCorrectedResults, neededStep } from '#lib/voterFlow/follow.ts';
import { chosenSelection, selectionOf } from '#lib/voterFlow/readFacts.ts';
import { readConstituenciesStep, readElectionsStep } from '#lib/voterFlow/readStep.ts';
import {
  addressCarrying,
  keptSelectionOfLoad,
  SELECTION_DEPENDENCY,
  selectionInForce
} from '#lib/voterFlow/selectionCookie.ts';
import type { ReadSelection } from '#lib/voterFlow/readFacts.ts';

export async function load({ data, depends, fetch, params, parent, route, untrack, url }) {
  depends(SELECTION_DEPENDENCY);
  const lang = getLocale();

  // Every read of the address is untracked, so that this load does not rerun on a navigation within the located views: a rerun streams the question and nomination data again and blanks the whole subtree through the layout's `ready` flag. Guarded by `layout.tracking.test.ts`.
  const { inForce, intent, address } = untrack(() => ({
    inForce: selectionInForce(url, keptSelectionOfLoad(data.voterSelection)),
    intent: intentOfRoute(route.id, params),
    address: { pathname: url.pathname, search: url.search }
  }));

  // The client is built from this route's own server-load data, not taken from `await parent()`: `parent()` resolves only when the root load's four Supabase round-trips have finished, and these reads run in parallel with them. Waiting would also delay the question heading past `afterNavigate`'s single-`requestAnimationFrame` focus reset, which does not retry. See this route's `+layout.server.ts`.
  const supabaseClient = createSupabaseUniversalClient({ fetch, cookies: data.supabaseCookies });
  const dataProvider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(data.projectId) });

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
    const step = neededStep(selection);
    if (step) {
      const input = {
        ...selectionData,
        selection: inForce,
        readCounts: async () => dataProvider.getNominationCounts()
      };
      if (step === 'constituencies') return { step, ...(await readConstituenciesStep(input)) };
      const { leaveWith, data: stepData } = await readElectionsStep(input);
      // The elections on offer may leave only one to choose, which the data root alone does not tell. It is kept as the voter's, and the same address is read again.
      if (leaveWith.electionId.length) redirect(307, addressCarrying(address, leaveWith));
      return { step, ...stepData };
    }
  }
  const { electionId: electionIds, constituencyId: constituencyIds } = selection;
  // The search goes along: it holds the selection, if the address names it, and the research parameters.
  leadToCorrectedResults(
    intent,
    electionId,
    (to) => `${buildRoute({ ...routeOfIntent(to), locale: lang })}${address.search}`
  );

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
