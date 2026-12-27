/**
 * `$extension-server`: the server-only public import surface of the downstream contract, server-only by its place under `lib/server/`. A downstream's `page.server.ts` files and server helpers import upstream code from here and from `$extension` only. This module re-exports; it holds no logic.
 */

/** The per-request admin writer factory, the writer it returns, the read of the caller's projects, and the page sizes, arguments and outcomes of the writer methods the contract names. */
export {
  type AccountLimits,
  type AccountOperationOutcome,
  type AccountPeopleOutcome,
  ACCOUNTS_PAGE_SIZE,
  type AccountsOutcome,
  type AccountsQuery,
  type AddProjectSubdomainOutcome,
  type AdminWriter,
  type CreateAccountOutcome,
  createAdminWriter,
  type CreateProjectOptions,
  type CreateProjectOutcome,
  type DeleteInvitationOutcome,
  type DeleteProjectOutcome,
  type InviteAccountAdminOutcome,
  type InviteProjectMemberOutcome,
  listCallerProjects,
  type MailAdminInvitationOutcome,
  PENDING_TASKS_PAGE_SIZE,
  type PendingTasksAcrossOutcome,
  type PendingTasksAcrossQuery,
  type PlansOutcome,
  PROJECT_HISTORY_PAGE_SIZE,
  PROJECT_NEWS_PAGE_SIZE,
  PROJECT_PEOPLE_PAGE_SIZE,
  type ProjectEntitlementsOutcome,
  type ProjectExtras,
  type ProjectHistoryOutcome,
  type ProjectHostOutcome,
  type ProjectNewsOutcome,
  type ProjectPeopleOutcome,
  type ProjectPeopleQuery,
  type ProjectsOverviewOutcome,
  type ProjectsOverviewQuery,
  type ProjectTemplatesOutcome,
  type RenameOutcome,
  type RevokeAccountAdminOutcome,
  type RevokeGrantOutcome,
  type SetProjectFeaturesOutcome,
  type SetProjectLocalesOutcome,
  type SetProjectStatusOutcome,
  type SetUpAccountOptions,
  type SetUpAccountOutcome,
  type SubdomainAvailability,
  type SubdomainAvailabilityOutcome,
  SUPPORT_TICKETS_PAGE_SIZE,
  type SupportTicketsAcrossOutcome,
  type SupportTicketsAcrossQuery,
  type UserProjectsOutcome,
  type WithdrawAccountInvitationOutcome
} from '#lib/api/adminWriter.ts';
/** The write of a project's offered locales that this server's next request already reads. */
export { setProjectLocalesAndRefresh } from '#lib/server/i18n/setProjectLocales.ts';
/** The gated Admin App form action and its refusal body. */
export { type AdminActionFailure, adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
/** The failures an Admin App form action answers. */
export { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
/** The export and import of a project's content by a writer of that project. */
export {
  exportProject,
  importProject,
  type ProjectExportOptions,
  type ProjectExportOutcome,
  type ProjectImportNotice,
  type ProjectImportOptions,
  type ProjectImportOutcome
} from '#lib/server/admin/projectContent.ts';
/** The copy of parts of one project into another by a writer of each. */
export {
  copyProject,
  PROJECT_COPY_PARTS,
  type ProjectCopyFailure,
  type ProjectCopyOptions,
  type ProjectCopyPart,
  type ProjectCopyPartOutcome,
  type ProjectCopyResult,
  type ProjectCopySource
} from '#lib/server/admin/projectCopy.ts';
/** The publishing of a project's set-up as a template, and the template as the source of a copy. */
export {
  projectTemplateSource,
  type ProjectTemplateSourceOutcome,
  publishProjectTemplate,
  type PublishTemplateOutcome
} from '#lib/server/admin/projectTemplate.ts';
