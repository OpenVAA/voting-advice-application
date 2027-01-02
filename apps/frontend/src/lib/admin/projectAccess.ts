import type { IconName } from '#lib/components/icon/index.ts';
import type { TranslationKey } from '#types/index.ts';

/** Who a project's apps are open to. */
export type ProjectAccess = 'closed' | 'contestants' | 'voters' | 'both' | 'maintenance' | 'suspended' | 'archived';

/** What decides a project's access. */
export type ProjectAccessFacts = {
  status: 'active' | 'suspended' | 'archived';
  openForVoters: boolean;
  contestantApp: boolean;
  underMaintenance: boolean;
};

/** How each access is shown: `stopped` for one nobody chose in the project's own settings to be in. */
export const PROJECT_ACCESS: Record<ProjectAccess, { icon: IconName; tone: 'plain' | 'open' | 'stopped' }> = {
  closed: { icon: 'locked', tone: 'plain' },
  contestants: { icon: 'show', tone: 'open' },
  voters: { icon: 'show', tone: 'open' },
  both: { icon: 'show', tone: 'open' },
  maintenance: { icon: 'warning', tone: 'stopped' },
  suspended: { icon: 'warning', tone: 'stopped' },
  archived: { icon: 'locked', tone: 'plain' }
};

/**
 * Who a project's apps are open to.
 * @param facts - The project's status and its three switches.
 * @returns The project's status when it is not active, then maintenance, then who the switches let in.
 */
export function projectAccessOf({
  status,
  openForVoters,
  contestantApp,
  underMaintenance
}: ProjectAccessFacts): ProjectAccess {
  if (status !== 'active') return status;
  if (underMaintenance) return 'maintenance';
  if (openForVoters) return contestantApp ? 'both' : 'voters';
  return contestantApp ? 'contestants' : 'closed';
}

/**
 * The translation key of an access's name.
 * @param access - The access.
 */
export function projectAccessKey(access: ProjectAccess): TranslationKey {
  return `adminApp.common.access.${access}`;
}
