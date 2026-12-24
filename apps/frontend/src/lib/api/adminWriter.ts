import { SupabaseAdminWriter } from './adapters/supabase/adminWriter/supabaseAdminWriter';
import { resolveAdapterConfig } from './dataProvider';
import type { AdapterSource } from './dataProvider';

export type {
  AdminContestantEntity,
  AdminEntityChanges,
  AdminEntityUpdateOutcome,
  AdminReorderOutcome,
  AnswerCounts,
  AnswerCountsOutcome,
  AnswersFitItem,
  AnswersFitOutcome,
  AnswerTotal,
  ContestantLinkTarget,
  CreateCategoryOutcome,
  CreateQuestionOutcome,
  CustomizationReadOutcome,
  CustomizationSaveOutcome,
  DeleteCategoryOutcome,
  DeleteOutcome,
  ImportQuestionsOutcome,
  NextSortOrderOutcome,
  NominationActionsOutcome,
  PendingTasksQuery,
  QuestionCategoriesOutcome,
  QuestionCategoryFields,
  QuestionCategoryInterchangeRow,
  QuestionCategoryReadOutcome,
  QuestionInterchangeRow,
  QuestionInterchangeRowsOutcome,
  QuestionReadOutcome,
  QuestionsAndCategoriesOutcome,
  SaveQuestionOutcome,
  ScopeExternalIdRow,
  ScopeExternalIdsOutcome,
  VersionedWriteOutcome
} from './adapters/supabase/adminWriter/supabaseAdminWriter';
export { PENDING_TASKS_PAGE_SIZE } from './adapters/supabase/adminWriter/supabaseAdminWriter';
export { toPublicAssetUrl } from './adapters/supabase/utils/storageUrl';

/**
 * Obtain an `AdminWriter` for ONE request, or for ONE job.
 *
 * Every call returns a FRESH instance. A shared admin writer would be the worst-consequence instance of the shared-state defect: the two long-running admin features run for MINUTES, so a second admin starting a job would rebind the first job's writer mid-run and the first job's remaining writes would execute under the second admin's configuration. The rebind window would not be the gap between two statements — it would be the whole job — so each job gets its own writer.
 *
 * Like its three sibling selectors, this module reads a client and is on `ADAPTER_BOUNDARY_ALLOWLIST`.
 * @param source - Where this request's or job's client comes from.
 * @returns An admin writer nothing else holds a reference to.
 */
export function createAdminWriter(source: AdapterSource): SupabaseAdminWriter {
  return new SupabaseAdminWriter(resolveAdapterConfig(source));
}
