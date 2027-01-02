import { getContestantEditing } from '@openvaa/app-shared';
import { contestantAppClosed } from '#lib/contestant/utils/registrationOffer.ts';
import { ADMIN_GRANTS, hasAnyGrant } from './roles';
import type { ContestantAppSettingsInput, ContestantEditing, ServedEntityType } from '@openvaa/app-shared';
import type { GrantClaim } from './roles';

/**
 * The lock that holds for an entity's own users, which an admin acting as the entity works past: `closed` when the Contestant App is closed (`access.contestantApp` is `false`), otherwise the value of `access.contestantEditing`, `open` when no lock holds.
 */
export type ContestantLock = ContestantEditing | 'closed';

/**
 * The host the Admin App is served on when it is not the Contestant App's own, and the project its paths name.
 */
export type AdminAppHost = { origin: string; project: string };

/**
 * What a Contestant App page knows of an admin acting as an entity: the entity named by the route and the lock that holds for the entity's own users.
 */
export type ActAsState = {
  /**
   * The type of the entity acted as, one the project serves.
   */
  entityType: ServedEntityType;
  /**
   * The id of the entity acted as.
   */
  entityId: string;
  /**
   * The lock that holds for the entity's own users, as {@link contestantLockOf} answers it.
   */
  contestantLock: ContestantLock;
  /**
   * Where the Admin App is served, absent when it is on this same host.
   */
  adminApp?: AdminAppHost;
};

/**
 * Whether a user on a Contestant App page acts as the entity the route names: the route names an entity, a grant that opens the Admin App reaches the project, and no editor grant names that very entity. An admin who edits the entity as its own editor is not acting as it.
 *
 * This is an app-entry decision, not the authorisation boundary: the database decides what the user may read and write, so a wrong `true` serves no data.
 *
 * @param grants - The grants that reach this project, as the data writer's `getProjectGrants` answers them.
 * @param entityType - The entity type the route names, if any.
 * @param entityId - The entity id the route names, if any.
 * @returns `true` when the user acts as the entity.
 */
export function isActAs(
  grants: ReadonlyArray<GrantClaim>,
  entityType: string | undefined,
  entityId: string | undefined
): boolean {
  if (!entityType || !entityId) return false;
  if (!hasAnyGrant(grants, ADMIN_GRANTS)) return false;
  return !grants.some(
    (grant) =>
      grant.scope === 'entity' &&
      grant.role === 'editor' &&
      grant.targetType === entityType &&
      grant.targetId === entityId
  );
}

/**
 * The lock that holds for an entity's own users under the given settings. A closed Contestant App wins over the editing lock.
 *
 * Like {@link isActAs}, this informs what a page shows; the database enforces the lock for the entity's own users and lets an admin through.
 *
 * @param appSettings - The settings to read.
 * @returns The lock, `open` when none holds.
 */
export function contestantLockOf(appSettings: ContestantAppSettingsInput): ContestantLock {
  return contestantAppClosed(appSettings) ? 'closed' : getContestantEditing(appSettings);
}
