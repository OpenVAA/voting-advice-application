/**
 * Resolve a request for an entity page of the Contestant App that names no entity, such as `/contestant/profile` or `/contestant/questions/<questionId>` (server-side). The view controller answers: the same page under the user's single entity, the app root for any other number of entities, or the gate's view at the URL asked for while one is pending. A sub-path that is not an entity page leads to the app root.
 *
 * The load never signs anyone out. Every target is built from the view the `page` param resolves to, so nothing of the requested path reaches the target unchecked. It takes `params` and `parent` from the request event and nothing else, and reads the `page` param alone.
 */

import { redirect } from '@sveltejs/kit';
import { addressOf, followData, intentOfEntityPage } from '#lib/contestantFlow/index.ts';

export async function load({ params, parent }) {
  const parentData = await parent();
  const intent = intentOfEntityPage(params.page);
  // A sub-path that names no entity page is no view: the app root decides what its asker sees.
  if (!intent) {
    if (parentData.gate === null) redirect(307, addressOf({ view: 'home' }));
    return {};
  }
  followData(intent, parentData);
  return {};
}
