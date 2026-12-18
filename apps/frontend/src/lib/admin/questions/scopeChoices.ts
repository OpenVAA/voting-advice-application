import { isValidResult } from '#lib/api/utils/isValidResult.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

/**
 * The elections and constituencies the Admin App's question pages scope by: the list's filters and the category and question forms' scope groups. Names are in the locale the data was read in.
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
 * The scope choices of the project's election and constituency data, as the data provider reads them.
 * @param electionData - The elections, or the error their read failed with.
 * @param constituencyData - The constituencies and their groups, or the error their read failed with.
 * @returns The elections, each with the constituency ids of its groups, and the constituencies; or null when either read failed.
 */
export function scopeChoicesOf(
  electionData: DPDataType['elections'] | Error | null | undefined,
  constituencyData: DPDataType['constituencies'] | Error | null | undefined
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
