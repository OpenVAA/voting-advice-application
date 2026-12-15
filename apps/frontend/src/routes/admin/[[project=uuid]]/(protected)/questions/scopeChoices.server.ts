import { scopeChoicesOf } from '#lib/admin/questions/scopeChoices.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { ScopeChoices } from '#lib/admin/questions/scopeChoices.ts';

/**
 * Read the project's elections and constituencies through the data provider, both at once, for a save that checks the posted scope ids against them. Names are in the request's locale.
 * @param source.fetch - The request's `fetch`.
 * @param source.locals - The request's `locals`.
 * @returns The elections, each with the constituency ids of its groups, and the constituencies; or null when either read failed.
 */
export async function readScopeChoices({
  fetch,
  locals
}: {
  fetch: typeof globalThis.fetch;
  locals: App.Locals;
}): Promise<ScopeChoices | null> {
  const locale = getLocale();
  const dataProvider = createDataProvider({ fetch, locals });
  const [electionData, constituencyData] = await Promise.all([
    dataProvider.getElectionData({ locale }).catch(asError),
    dataProvider.getConstituencyData({ locale }).catch(asError)
  ]);
  return scopeChoicesOf(electionData, constituencyData);
}

/** A rejected read as an `Error`, which `isValidResult` reports and refuses. */
function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error('Read failed');
}
