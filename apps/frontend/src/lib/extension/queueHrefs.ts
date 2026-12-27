import { PENDING_TASKS_QUERY } from '#lib/admin/pendingTasks/listQuery.ts';
import { supportHref } from '#lib/admin/support/listQuery.ts';
import { getDefaultLocale } from '#lib/i18n/index.ts';
import { buildRoute } from '#lib/routes/index.ts';
import type { PendingTaskKind } from '@openvaa/app-shared';

/**
 * The address of a project's pending tasks, narrowed as given.
 *
 * It carries no locale prefix, since the project's locales may differ from the current page's, so a link to it carries `data-sveltekit-reload`.
 * @param projectId - The project.
 * @param filters - `kind`: the kind of task; `electionId`: the election; `q`: the search text.
 * @returns The path with its search part.
 */
export function pendingTasksHref(
  projectId: string,
  { kind, electionId, q }: { kind?: PendingTaskKind; electionId?: string; q?: string } = {}
): string {
  return PENDING_TASKS_QUERY.href(unprefixedRoute('AdminAppPendingTasks', projectId), {
    kind,
    election: electionId,
    q
  });
}

/**
 * The address of a project's Support page with one ticket opened. It carries no locale prefix, as {@link pendingTasksHref} explains.
 * @param projectId - The project.
 * @param ticketId - The ticket.
 * @returns The path with its search part.
 */
export function supportTicketHref(projectId: string, ticketId: string): string {
  return supportHref(unprefixedRoute('AdminAppSupport', projectId), { ticket: ticketId, status: 'all', page: 1 });
}

/** An Admin App page of a project, in the locale that is served without a prefix. */
function unprefixedRoute(route: 'AdminAppPendingTasks' | 'AdminAppSupport', projectId: string): string {
  return buildRoute({ route, project: projectId, locale: getDefaultLocale() });
}
