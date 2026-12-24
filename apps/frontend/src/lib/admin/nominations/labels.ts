import { isKeyOf } from '#lib/admin/utils/isKeyOf.ts';
import type { EntityType } from '@openvaa/data';
import type { TranslationKey } from '#types/index.ts';

/**
 * The words of nominations in the Admin App, for the values its data carries.
 */

/** Why a nomination was not written, as the page's actions answer it. */
export type NominationRefusal =
  'changed' | 'not-found' | 'parent-required' | 'shape' | 'listed' | 'duplicate' | 'invalid';

/** What the entity a nomination is under is called, by the nominated entity's type. An alliance is under none. */
export const PARENT_LABELS: Readonly<Record<EntityType, TranslationKey>> = {
  candidate: 'adminApp.nominations.partyOrFaction',
  faction: 'adminApp.contestants.columns.party',
  organization: 'adminApp.contestants.columns.alliance',
  alliance: 'adminApp.contestants.columns.alliance'
};

/** The message of each refusal. */
export const NOMINATION_REFUSAL_KEYS: Readonly<Record<NominationRefusal, TranslationKey>> = {
  changed: 'adminApp.nominations.refusals.changed',
  'not-found': 'adminApp.nominations.refusals.notFound',
  'parent-required': 'adminApp.nominations.errors.parent',
  shape: 'adminApp.nominations.refusals.shape',
  listed: 'adminApp.nominations.refusals.listed',
  duplicate: 'adminApp.nominations.refusals.duplicate',
  invalid: 'adminApp.nominations.refusals.invalid'
};

/**
 * The message of what a refused nomination write answered.
 * @param data - The answer of the action, if it gave one.
 */
export function nominationRefusalKey(data: Record<string, unknown> | undefined): TranslationKey {
  const reason = data?.reason;
  return typeof reason === 'string' && isKeyOf(NOMINATION_REFUSAL_KEYS, reason)
    ? NOMINATION_REFUSAL_KEYS[reason]
    : 'adminApp.contestants.refusals.failure';
}
