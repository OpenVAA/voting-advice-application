/**
 * Load the Admin App's question list: every category and question of the project, drafts included, with each question's answer counts and what the filters choose from.
 *
 * The load reads `url.searchParams` on purpose: the filters are in the URL, so a filtered view can be bookmarked, shared and reloaded. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them. The filtering itself happens on the page, over the whole project's rows.
 *
 * Admission is the protected layout's. A user it does not admit is answered with empty lists and no read is made; the tables' row-level security shows drafts only to a caller with `project.edit_questions`, and the answer counts are refused in the database to anyone else.
 *
 * The rows are read from the tables, not through `get_questions`, which leaves drafts out. The rows, the answer counts, and the elections and constituencies are read in parallel. The load returns the parsed query, the rows exactly as the writer read them, the counts keyed by question id, and the elections, each with the ids of its constituencies, and the constituencies, named in the request's locale. When the counts cannot be read, `counts` is null and the list is still returned; when the elections or constituencies cannot be read, both are empty and the list is still returned; when the rows cannot be read, `error` is true. It never returns any part of the session.
 */

import { parseQuestionListQuery } from '#lib/admin/questions/listQuery.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { isValidResult } from '#lib/api/utils/isValidResult.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { AnswerCountsOutcome } from '#lib/api/adminWriter.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

/** One election the list filters by, with the ids of the constituencies its constituency groups hold. */
export interface QuestionListElection {
  id: string;
  name: string;
  constituencyIds: Array<string>;
}

/** One constituency the list filters by. */
export interface QuestionListConstituency {
  id: string;
  name: string;
}

/** The answer counts of the project's questions keyed by question id; a question with no entry has no count available. */
export type QuestionListCounts = Record<string, { candidates: number; organizations: number }>;

export async function load({ fetch, locals, parent, url }) {
  const query = parseQuestionListQuery(url.searchParams);
  const empty = {
    query,
    categories: new Array<AdminQuestionCategoryRow>(),
    questions: new Array<AdminQuestionRow>(),
    counts: null as QuestionListCounts | null,
    elections: new Array<QuestionListElection>(),
    constituencies: new Array<QuestionListConstituency>(),
    error: false
  };
  const { admitted } = await parent();
  if (!admitted) return empty;

  const locale = getLocale();
  const writer = createAdminWriter({ fetch, locals });
  const dataProvider = createDataProvider({ fetch, locals });
  const [rows, counts, electionData, constituencyData] = await Promise.all([
    writer.readQuestionManagement(),
    writer.questionAnswerCounts(),
    dataProvider.getElectionData({ locale }).catch(asError),
    dataProvider.getConstituencyData({ locale }).catch(asError)
  ]);
  if (rows.type !== 'success') return { ...empty, error: true };

  return {
    ...empty,
    categories: rows.categories,
    questions: rows.questions,
    counts: countsOf(counts),
    ...filterChoicesOf(electionData, constituencyData)
  };
}

/** The counts as a plain object, which the load's serialization carries, or null when they could not be read. */
function countsOf(outcome: AnswerCountsOutcome): QuestionListCounts | null {
  return outcome.type === 'success' ? Object.fromEntries(outcome.counts) : null;
}

/** The elections, each with the constituency ids of its groups, and the constituencies; both empty when either read failed. */
function filterChoicesOf(
  electionData: DPDataType['elections'] | Error,
  constituencyData: DPDataType['constituencies'] | Error
): { elections: Array<QuestionListElection>; constituencies: Array<QuestionListConstituency> } {
  if (
    !isValidResult(electionData, { allowEmpty: true, dataKey: 'elections' }) ||
    !isValidResult(constituencyData, { allowEmpty: true, dataKey: 'constituencies' })
  )
    return { elections: [], constituencies: [] };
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
