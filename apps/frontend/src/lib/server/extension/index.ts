/**
 * `$extension-server`: the server-only public import surface of the downstream contract, server-only by its place under `lib/server/`. A downstream's `page.server.ts` files, API endpoints and server helpers import upstream code from here and from `$extension` only. This module re-exports; it holds no logic.
 */

/** The per-request admin writer factory, the writer it returns, the read of the caller's projects, and the page sizes, arguments and outcomes of the writer methods the contract names. */
export {
  type AccountLimits,
  type AccountPeopleOutcome,
  ACCOUNTS_PAGE_SIZE,
  type AccountsOutcome,
  type AccountsQuery,
  type AddProjectSubdomainOutcome,
  type AdminWriter,
  type AnswerCountsOutcome,
  type CollectionRowsOutcome,
  type CreateAccountOutcome,
  createAdminWriter,
  type CreateProjectOptions,
  type CreateProjectOutcome,
  type DeleteAccountInvitationOutcome,
  type DeleteInvitationOutcome,
  type DeleteProjectOutcome,
  type EntityImportResult,
  type InviteAccountAdminOutcome,
  type InviteProjectMemberOutcome,
  listCallerProjects,
  type MailAdminInvitationOutcome,
  type OperatorWriteOutcome,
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
  type QuestionsAndCategoriesOutcome,
  type RenameOutcome,
  type RevokeAccountAdminOutcome,
  type RevokeGrantOutcome,
  type SetProjectExtrasOutcome,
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
  type SuspendAccountOutcome,
  type UserProjectsOutcome
} from '#lib/api/adminWriter.ts';
/** Whom a request with a bearer token acts for: the caller of an endpoint that another program calls, with what previewing a change and making it answer. */
export {
  type ApplyPreviewOutcome,
  type BearerCaller,
  type PreviewOutcome,
  readBearerCaller
} from '#lib/api/bearerCaller.ts';
/** The answer to a caller {@link readBearerCaller} does not accept, which tells a program where to learn how to sign in. */
export { unauthorized } from './unauthorized';
/** The Commands of the Admin App that a program may be given as tools, which {@link BearerCaller} runs by name, and those of them it previews. */
export {
  type CommandForProgram,
  listCommandsForPrograms,
  PREVIEWED_COMMANDS
} from '#lib/server/commands/admin/index.ts';
/** The structured logger. A record holds no person's data and no token. */
export { log } from '@openvaa/app-shared';
/** What the project's settings are, the values of one group, and what is said of a change of them before it is made. */
export {
  describeSettings,
  previewSettingsAdvice,
  readSettings,
  type SettingDescription,
  type SettingNotice,
  type SettingsAdvice,
  type SettingsGroupDescription,
  type SettingsReadOutcome
} from '#lib/server/admin/settingsReading.ts';
/** The locales of a project other than the request's. */
export { readProjectLocales } from '#lib/server/i18n/readProjectLocales.ts';
/** The write of a project's offered locales that this server's next request already reads. */
export { setProjectLocalesAndRefresh } from '#lib/server/i18n/setProjectLocales.ts';
/** The gated Admin App form action and its refusal body. */
export { type AdminActionFailure, adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
/** The address where a person invited to the Admin App asks for a sign-in link. */
export { adminSignInLinkUrl } from '#lib/server/admin/adminSignInLinkUrl.ts';
/** Whether a project can be set up by the caller, by answering the setup's steps on the list of getting started. */
export { setupOffer, type SetupState } from '#lib/server/admin/projectSetup.ts';
/** The failures an Admin App form action answers. */
export { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
/** The export and import of a project's content by a writer of that project, and what an import would do. */
export {
  exportProject,
  importProject,
  previewProjectImport,
  projectContentSchema,
  type ProjectExportOptions,
  type ProjectExportOutcome,
  type ProjectImportNotice,
  type ProjectImportOptions,
  type ProjectImportOutcome,
  type ProjectImportPreviewOutcome,
  type ProjectImportPreviewRow
} from '#lib/server/admin/projectContent.ts';
/** The members that name the format of the document {@link exportProject} writes and {@link importProject} takes. */
export { PROJECT_CONTENT_HEADER } from '#lib/server/admin/projectReader.ts';
/** An answered question that an import would change, with what a person is warned of before it. */
export type { AnsweredQuestionChange } from '#lib/server/admin/answeredQuestions.ts';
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
  type PublishProjectTemplateOutcome
} from '#lib/server/admin/projectTemplate.ts';
