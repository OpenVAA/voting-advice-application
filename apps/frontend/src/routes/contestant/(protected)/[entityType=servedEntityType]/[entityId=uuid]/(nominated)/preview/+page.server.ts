/**
 * Ask the view controller whether an entity's preview is served (server-side), with the one fact only this load reads: `isPreviewOpen`, answered from rows the server read in this request. A closed preview is redirected to the entity's home; with no answer the page is served and fails open, since nothing of the preview is secret to its own entity.
 *
 * The load takes `fetch`, `locals`, `params` and `parent` from the request event and nothing else. It is a page load so that it runs on every arrival and sees an answer saved in the same visit.
 */

import { createDataProvider } from '#lib/api/dataProvider.ts';
import { followData } from '#lib/contestantFlow/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { isPreviewOpen } from '#lib/server/contestant/previewOpen.ts';

export async function load({ fetch, locals, params, parent }) {
  const parentData = await parent();
  const { contestantUserData, questionData } = parentData;
  const open =
    parentData.gate === null && contestantUserData
      ? await isPreviewOpen({
          dataProvider: createDataProvider({ fetch, locals }),
          locale: getLocale(),
          userData: contestantUserData,
          questionData
        })
      : undefined;
  followData({ view: 'preview', entity: { type: params.entityType, id: params.entityId } }, parentData, open);
  return {};
}
