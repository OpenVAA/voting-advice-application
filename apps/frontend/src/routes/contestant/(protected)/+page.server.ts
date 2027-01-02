/**
 * Ask the view controller what a signed-in user who asks for the root of the Contestant App gets (server-side): the gate's view while one is pending, the read-failure view, the nothing-to-edit view, the selection, or the home of the user's single entity.
 *
 * The load takes `parent` from the request event and nothing else: it reads no `url` property, no `route` and no param. It signs nobody out.
 */

import { followData } from '#lib/contestantFlow/index.ts';

const VIEWS = { readFailed: 'readFailed', nothingToEdit: 'nothingToEdit', selectEntity: 'select' } as const;

export async function load({ parent }): Promise<{ view?: 'nothingToEdit' | 'select' | 'readFailed' }> {
  const shown = followData({ view: 'home' }, await parent())?.view;
  return shown && shown in VIEWS ? { view: VIEWS[shown as keyof typeof VIEWS] } : {};
}
