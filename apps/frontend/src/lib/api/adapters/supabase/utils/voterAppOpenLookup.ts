import { createSupabaseAnonClient } from '$lib/supabase/anon';
import { SupabaseDataProvider } from '../dataProvider/supabaseDataProvider';

/**
 * Whether the voter app is open to an anonymous visitor, read from the settings the provider answers.
 *
 * The answer is the one an anonymous visitor's voter layout renders from: an `access.voterApp` of `false` closes the app, and so does a closed project, which `getAppSettings` answers with `access.voterApp: false`. An `access.underMaintenance` of `true` closes it too. Settings with no `access` root leave it open. A provider that rejects answers closed.
 *
 * @param provider - Something answering `getAppSettings`, normally a `SupabaseDataProvider` over an anonymous client.
 * @returns `true` when the voter app is open.
 */
export async function lookupVoterAppOpen(provider: Pick<SupabaseDataProvider, 'getAppSettings'>): Promise<boolean> {
  try {
    const { access } = await provider.getAppSettings();
    return access?.voterApp !== false && access?.underMaintenance !== true;
  } catch {
    return false;
  }
}

/**
 * A lookup of whether the configured project's voter app is open, read as an anonymous visitor.
 *
 * The client carries no session on purpose: a grant holder reads a closed project's settings row and would see the app as open, but the app is open or closed for the anonymous visitor. Each call builds a fresh provider over a fresh anonymous client, so no adapter instance outlives one lookup; a caller that wants fewer lookups caches the answers.
 *
 * @param options.fetch - The `fetch` the client and the provider use.
 * @returns A function answering whether the voter app is open; it never rejects.
 */
export function anonVoterAppOpenLookup({ fetch }: { fetch: Fetch }): () => Promise<boolean> {
  return async () => {
    try {
      return await lookupVoterAppOpen(new SupabaseDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }) }));
    } catch {
      // The provider cannot be built, e.g. without a configured project.
      return false;
    }
  };
}
