import { createDataWriter } from '#lib/api/dataWriter.ts';
import { browser } from '$app/env';
import { pageProjectIdOrNull } from './pageProject';

/**
 * Throw unless running in a browser. The context writer sites assert this before building a writer, so the `browser` arm can take the tab's memoised Supabase client without an adapter checking its own environment.
 */
export function assertBrowser(): void {
  if (!browser) throw new Error('Writer methods in contexts can only be called in a browser environment');
}

/**
 * Build a `DataWriter` for one browser write. Every call returns a fresh writer over the tab's memoised Supabase client, for the page's project read at the call.
 *
 * On a projectless page (the deployment host's login, forgot-password, email-sent and password-reset pages) the writer is built with a `null` project. It serves the session-only methods those pages call, the sign-out subscription, logout and setting a password; its project-scoped methods fail there.
 * @returns A new writer.
 */
export function prepareDataWriter(): ReturnType<typeof createDataWriter> {
  assertBrowser();
  return createDataWriter({ fetch, browser: true, projectId: pageProjectIdOrNull() });
}
