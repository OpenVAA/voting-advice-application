import { createDataProvider } from '#lib/api/dataProvider.ts';
import { isValidResult } from '#lib/api/utils/isValidResult.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

/**
 * The elections and constituencies the Admin App's question pages scope by: the list's filters and the category form's scope groups. Names are in the request's locale.
 */

/** One election, with the ids of the constituencies its constituency groups hold. */
export interface QuestionListElection {
  id: string;
  name: string;
  constituencyIds: Array<string>;
}

/** One constituency. */
export interface QuestionListConstituency {
  id: string;
  name: string;
}

/** The elections and constituencies of the project. */
export interface ScopeChoices {
  elections: Array<QuestionListElection>;
  constituencies: Array<QuestionListConstituency>;
}

/**
 * Read the project's elections and constituencies through the data provider, both at once.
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

function scopeChoicesOf(
  electionData: DPDataType['elections'] | Error,
  constituencyData: DPDataType['constituencies'] | Error
): ScopeChoices | null {
  if (
    !isValidResult(electionData, { allowEmpty: true, dataKey: 'elections' }) ||
    !isValidResult(constituencyData, { allowEmpty: true, dataKey: 'constituencies' })
  )
    return null;
  const groups = new Map(constituencyData.groups.map((group) => [group.id, group.constituencyIds]));
  return {
    elections: electionData.map((election) => ({
      id: election.id,
      name: election.name ?? '',
      constituencyIds: [...new Set(election.constituencyGroupIds.flatMap((id) => groups.get(id) ?? []))]
    })),
    constituencies: constituencyData.constituencies.map(({ id, name }) => ({ id, name: name ?? '' }))
  };
}

/** A rejected read as an `Error`, which `isValidResult` reports and refuses. */
function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error('Read failed');
}
