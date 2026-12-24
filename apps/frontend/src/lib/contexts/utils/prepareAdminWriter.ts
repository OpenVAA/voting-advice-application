import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requirePageProjectId } from './pageProject';
import { assertBrowser } from './prepareDataWriter';

/**
 * Build an `AdminWriter` for ONE browser write, over the tab's memoized Supabase client, for the page's project read at the call.
 * It lives in its own module, borrowing the guard from its sibling, because the root layout initialises the auth context on EVERY page: a shared module would put the admin writer on the module graph of the voter app, which never calls one. With both writer kinds in one module the root layout's chunk carries the admin writer; with them split it does not.
 * @returns An admin writer nothing else holds a reference to.
 * @throws `No project on this page` on a projectless page.
 */
export function prepareAdminWriter(): ReturnType<typeof createAdminWriter> {
  assertBrowser();
  return createAdminWriter({ fetch, browser: true, projectId: requirePageProjectId() });
}
