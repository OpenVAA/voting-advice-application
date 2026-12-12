import type { PendingTask, PendingTaskKind, PendingTasksPage } from '@openvaa/app-shared';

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
 * Whether the user may resolve the rows of `kind`: a name change with the right to decide names, every other kind with the right to resolve nominations.
 * @param kind - The kind of queue row.
 * @param rights - The user's rights.
 * @returns Whether the rows of that kind are the user's to resolve.
 */
export function mayResolveKind(kind: PendingTaskKind, rights: ResolveRights): boolean {
  return kind === 'name-change' ? rights.names : rights.nominations;
}

/**
 * Whether the user may resolve `row`, by its kind ({@link mayResolveKind}).
 * @param row - The queue row.
 * @param rights - The user's rights.
 * @returns Whether the row's actions are the user's.
 */
export function mayResolveRow(row: PendingTask, rights: ResolveRights): boolean {
  return mayResolveKind(row.kind, rights);
}

/**
 * Whether the user may resolve some row of a view of the queue: with `kind`, a view narrowed to that kind, the rows of that kind; without, a row of either kind.
 * @param rights - The user's rights.
 * @param kind - The kind the view is narrowed to, if any.
 * @returns Whether the view holds rows the user may resolve.
 */
export function mayResolveAny(rights: ResolveRights, kind?: PendingTaskKind): boolean {
  return kind ? mayResolveKind(kind, rights) : rights.nominations || rights.names;
}
