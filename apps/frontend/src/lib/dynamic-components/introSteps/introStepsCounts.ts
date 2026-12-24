import { log } from '@openvaa/app-shared';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { selectionDataOf } from '#lib/routes/index.ts';
import { projectOfLoad } from '#lib/utils/loadProject.ts';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';
import type { AdapterSource } from '#lib/api/dataProvider.ts';
import type { RootSelectionData } from '#lib/routes/index.ts';

/** The root load's data that `introStepsCounts` reads: the members `selectionDataOf` takes, each as a promise or a value, the request's project and the pass's Supabase client. */
type IntroStepsParentData = {
  [K in keyof RootSelectionData]: RootSelectionData[K] | Promise<RootSelectionData[K]>;
} & { projectId?: string | null; supabaseClient: Extract<AdapterSource, { client: unknown }>['client'] };

/**
 * Load the nomination counts from which `IntroSteps` lists only the selection steps the voter will meet, for the `load` of a page that shows it.
 *
 * They are read only when the page shows the steps and there is more than one election, because a single election is always on offer. Without counts, as when a read fails, every election counts as on offer. The URL is not read.
 *
 * The loads import this file and not the folder's `index.ts`, so that they do not pull in the component.
 * @param options.fetch - The load's `fetch`.
 * @param options.parent - The load's `parent`.
 * @param options.showSteps - Whether the page shows the steps under the given settings.
 * @returns The page data `IntroSteps` is given: the counts, or an empty object when they are not needed or could not be read.
 */
export async function introStepsCounts({
  fetch,
  parent,
  showSteps
}: {
  fetch: Fetch;
  parent: () => Promise<IntroStepsParentData>;
  showSteps: (settings: AppSettings) => boolean;
}): Promise<{ nominationCounts?: Array<NominationCount> }> {
  const { appSettingsData, constituencyData, electionData, projectId, supabaseClient } = await parent();
  const selectionData = selectionDataOf({
    appSettingsData: await appSettingsData,
    electionData: await electionData,
    constituencyData: await constituencyData
  });
  if (!selectionData || !showSteps(selectionData.appSettings) || selectionData.dataRoot.elections.length < 2) return {};
  try {
    return {
      nominationCounts: await createDataProvider({
        fetch,
        client: supabaseClient,
        projectId: projectOfLoad(projectId)
      }).getNominationCounts()
    };
  } catch (e) {
    log.error('Could not read the nomination counts; the steps are listed for every election.', { err: e });
    return {};
  }
}
