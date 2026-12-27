/**
 * `$extension-server`: the server-only public import surface of the downstream contract, server-only by its place under `lib/server/`. A downstream's `page.server.ts` files, API endpoints and server helpers import upstream code from here and from `$extension` only. This module re-exports; it holds no logic.
 */

/** The per-request admin writer factory, the writer it returns, the read of the caller's projects, and the outcome types of the writer reads the contract names. */
export {
  type AdminWriter,
  createAdminWriter,
  listCallerProjects,
  type PendingTasksAcrossOutcome,
  type PendingTasksAcrossQuery,
  type SetProjectLocalesOutcome,
  type UserProjectsOutcome
} from '#lib/api/adminWriter.ts';
/** Whom a request with a bearer token acts for: the caller of an endpoint that another program calls. */
export { type BearerCaller, readBearerCaller } from '#lib/api/bearerCaller.ts';
/** The locales of a project other than the request's. */
export { readProjectLocales } from '#lib/server/i18n/readProjectLocales.ts';
/** The write of a project's offered locales that this server's next request already reads. */
export { setProjectLocalesAndRefresh } from '#lib/server/i18n/setProjectLocales.ts';
/** The gated Admin App form action and its refusal body. */
export { type AdminActionFailure, adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
/** The failures an Admin App form action answers. */
export { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
/** The export and import of a project's content by a writer of that project, and what an import would do. */
export {
  exportProject,
  importProject,
  previewProjectImport,
  type ProjectExportOptions,
  type ProjectExportOutcome,
  type ProjectImportNotice,
  type ProjectImportOptions,
  type ProjectImportOutcome,
  type ProjectImportPreviewOutcome,
  type ProjectImportPreviewRow
} from '#lib/server/admin/projectContent.ts';
