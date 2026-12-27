import { SupabaseAccountAdminWriter } from './adapters/supabase/adminWriter/supabaseAccountAdminWriter';
import { SupabaseAdminWriter } from './adapters/supabase/adminWriter/supabaseAdminWriter';
import { readUserProjects } from './adapters/supabase/utils/userProjects';
import { resolveAdapterConfig } from './dataProvider';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from './adapters/supabase/supabaseAdapter.type';
import type { UserProjectsOutcome } from './adapters/supabase/utils/userProjects';
import type { AdapterSource } from './dataProvider';

export type {
  AccountLimits,
  AccountPeopleOutcome,
  AccountsOutcome,
  AccountsQuery,
  AddProjectSubdomainOutcome,
  CreateAccountOutcome,
  CreateProjectOptions,
  CreateProjectOutcome,
  DeleteAccountInvitationOutcome,
  DeleteProjectOutcome,
  InviteAccountAdminOutcome,
  MailAdminInvitationOutcome,
  OperatorWriteOutcome,
  PlansOutcome,
  ProjectEntitlementsOutcome,
  ProjectExtras,
  ProjectHistoryOutcome,
  ProjectHostOutcome,
  ProjectNewsOutcome,
  ProjectsOverviewOutcome,
  ProjectsOverviewQuery,
  ProjectTemplateOutcome,
  ProjectTemplatesOutcome,
  RenameOutcome,
  RevokeAccountAdminOutcome,
  SetProjectExtrasOutcome,
  SetUpAccountOptions,
  SetUpAccountOutcome,
  SubdomainAvailability,
  SubdomainAvailabilityOutcome,
  SuspendAccountOutcome
} from './adapters/supabase/adminWriter/accountAdminOutcomes';
export type {
  AdminRpcRefusal,
  ContentWriteOutcome,
  DeleteOutcome,
  VersionedWriteOutcome
} from './adapters/supabase/adminWriter/adminRpcOutcome';
export type { ContestantListFilters } from './adapters/supabase/adminWriter/contestantFilters';
export { contestantFiltersOf } from './adapters/supabase/adminWriter/contestantFilters';
export {
  ACCOUNTS_PAGE_SIZE,
  PROJECT_HISTORY_PAGE_SIZE,
  PROJECT_NEWS_PAGE_SIZE
} from './adapters/supabase/adminWriter/supabaseAccountAdminWriter';
export type {
  AdminContestantEntity,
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
  ScopeExternalIdsOutcome
} from './adapters/supabase/adminWriter/supabaseAdminWriter';
export type {
  CollectionRow,
  CollectionRowsOutcome,
  CollectionTable,
  CreateCollectionRowOutcome,
  DeletionCount,
  EntityTable,
  NominationsRefusal,
  RowDeletion
} from './adapters/supabase/adminWriter/supabaseCollectionAdminWriter';
export { RowDeletionSchema } from './adapters/supabase/adminWriter/supabaseCollectionAdminWriter';
export type { EntityFiles, VoterVisibility } from './adapters/supabase/adminWriter/supabaseEntityAdminWriter';
export type {
  EntityImportResult,
  EntityReach,
  ImportEntitiesOutcome,
  NominationRow
} from './adapters/supabase/adminWriter/supabaseImportAdminWriter';
export type { MailingWriteOutcome } from './adapters/supabase/adminWriter/supabaseMailingAdminWriter';
export { MAILINGS_PAGE_SIZE } from './adapters/supabase/adminWriter/supabaseMailingAdminWriter';
export type { CreateContestantOutcome } from './adapters/supabase/adminWriter/supabaseNominationAdminWriter';
export type { OfficialListRefusal } from './adapters/supabase/adminWriter/supabaseOfficialListAdminWriter';
export type {
  DeleteInvitationOutcome,
  DeleteSupportTicketsOutcome,
  InviteProjectMemberOutcome,
  PendingTasksAcrossOutcome,
  PendingTasksAcrossQuery,
  ProjectPeopleOutcome,
  ProjectPeopleQuery,
  ResolveSupportTicketsOutcome,
  RevokeGrantOutcome,
  SetProjectFeaturesOutcome,
  SetProjectLocalesOutcome,
  SetProjectStatusOutcome,
  SupportTicketsAcrossOutcome,
  SupportTicketsAcrossQuery,
  SupportTicketsOutcome,
  SupportTicketsQuery
} from './adapters/supabase/adminWriter/supabaseProjectAdminWriter';
export {
  PENDING_TASKS_PAGE_SIZE,
  PROJECT_PEOPLE_PAGE_SIZE,
  SUPPORT_TICKETS_PAGE_SIZE
} from './adapters/supabase/adminWriter/supabaseProjectAdminWriter';
export type {
  ProjectSettings,
  SaveAppSettingsOutcome,
  SaveSettingsOutcome,
  TextOverrides
} from './adapters/supabase/adminWriter/supabaseSettingsAdminWriter';
export type { NominationName } from './adapters/supabase/adminWriter/supabaseStructureAdminWriter';
export { toPublicAssetUrl } from './adapters/supabase/utils/storageUrl';
export type { UserProjectsOutcome } from './adapters/supabase/utils/userProjects';

/** The admin writer {@link createAdminWriter} returns. */
export type AdminWriter = SupabaseAdminWriter;

/**
 * Obtain an `AdminWriter` for ONE request, or for ONE job.
 *
 * Every call returns a FRESH instance. A shared admin writer would be the worst-consequence instance of the shared-state defect: the two long-running admin features run for MINUTES, so a second admin starting a job would rebind the first job's writer mid-run and the first job's remaining writes would execute under the second admin's configuration. The rebind window would not be the gap between two statements — it would be the whole job — so each job gets its own writer.
 *
 * Like its sibling selectors, this module reads a client and is on `ADAPTER_BOUNDARY_ALLOWLIST`.
 * @param source - Where this request's or job's client comes from.
 * @returns An admin writer nothing else holds a reference to.
 */
export function createAdminWriter(source: AdapterSource): SupabaseAdminWriter {
  return new SupabaseAdminWriter(resolveAdapterConfig(source));
}

/**
 * Obtain the writer of the operations on accounts for one request. It has no project, so it works also on a request that names none.
 * @param source - The request's `fetch` and `locals`, whose client is the request's own.
 * @returns A writer nothing else holds a reference to.
 */
export function createAccountAdminWriter({
  fetch,
  locals
}: {
  fetch: Fetch;
  locals: { supabase: SupabaseClient<SupabaseDatabase> };
}): SupabaseAccountAdminWriter {
  return new SupabaseAccountAdminWriter(resolveAdapterConfig({ fetch, client: locals.supabase, projectId: null }));
}

/**
 * Every project the signed-in caller's grants reach, in every account and whatever its status, each with the widest grant that reaches it and the permissions the caller holds there. Read through the request's own client and with no project, so it works before one is chosen.
 * @param source - The request's `locals`, whose client is the request's own.
 * @returns `success` with the projects, or a failure.
 */
export function listCallerProjects(source: {
  locals: { supabase: SupabaseClient<SupabaseDatabase> };
}): Promise<UserProjectsOutcome> {
  return readUserProjects(source.locals.supabase);
}
