import type { PendingTask, PendingTasksPage } from '@openvaa/app-shared';

/** Which rows of the pending-tasks queue the user may resolve: the nomination rows, which ask `nomination.confirm`, and the name changes, which ask `project.edit_entities`. */
export interface ResolveRights {
  nominations: boolean;
  names: boolean;
}

/** The rights of a user who may resolve no row. */
export const NO_RESOLVE_RIGHTS: Readonly<ResolveRights> = { nominations: false, names: false };

/**
 * The rights the database answered with a page of the queue.
 * @param page - The page as `admin_pending_tasks` answered it.
 * @returns The rights.
 */
export function resolveRightsOf(
  page: Pick<PendingTasksPage, 'may_resolve_nominations' | 'may_resolve_names'>
): ResolveRights {
  return { nominations: page.may_resolve_nominations, names: page.may_resolve_names };
}

/**
 * Whether the user may resolve `row`: a name change with the right to decide names, every other row with the right to resolve nominations.
 * @param row - The queue row.
 * @param rights - The user's rights.
 * @returns Whether the row's actions are the user's.
 */
export function mayResolveRow(row: PendingTask, rights: ResolveRights): boolean {
  return row.kind === 'name-change' ? rights.names : rights.nominations;
}

/**
 * Whether the user may resolve any kind of row.
 * @param rights - The user's rights.
 * @returns Whether either right is held.
 */
export function mayResolveAny(rights: ResolveRights): boolean {
  return rights.nominations || rights.names;
}
