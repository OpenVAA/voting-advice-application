/**
 * The plural route segments of the `/results` lists and the entity types they name.
 */

import type { EntityType } from '@openvaa/data';

/** The three plural route segments the `etPl` matcher admits on the `entityTab` param. */
export type EntityPlural = 'candidates' | 'organizations' | 'alliances';

/**
 * Narrow a raw `entityTab` route param to {@link EntityPlural}, or `undefined` when it is absent or is not one of the three.
 *
 * The `etPl` matcher already guards the route, but this narrowing does not trust a URL string on the strength of that. An absent and an invalid param both mean "no explicit plural in the URL".
 *
 * @param raw - `page.params.entityTab`, or any candidate string.
 * @returns The narrowed plural, or `undefined`.
 */
export function narrowEntityPlural(raw: string | undefined): EntityPlural | undefined {
  return raw === 'candidates' || raw === 'organizations' || raw === 'alliances' ? raw : undefined;
}

/**
 * Map an entity type to its plural route segment.
 *
 * Returns `undefined` for an absent or unrecognised type, for which the address carries no segment.
 *
 * @param type - The active entity type, typically `voterContext.currentResultsEntityType`.
 * @returns The plural segment, or `undefined`.
 */
export function pluralForEntityType(type: EntityType | undefined): EntityPlural | undefined {
  if (type === 'candidate') return 'candidates';
  if (type === 'organization') return 'organizations';
  if (type === 'alliance') return 'alliances';
  return undefined;
}

/** The entity type each plural route segment names. */
const ENTITY_TYPE_BY_PLURAL: Record<EntityPlural, EntityType> = {
  candidates: 'candidate',
  organizations: 'organization',
  alliances: 'alliance'
};

/**
 * Map a raw `entityTab` route param to the entity type it names, the inverse of {@link pluralForEntityType}.
 *
 * @param raw - `page.params.entityTab`, or any candidate string.
 * @returns The entity type, or `undefined` when the param is absent or is not one of the plurals.
 */
export function entityTypeForPlural(raw: string | undefined): EntityType | undefined {
  const plural = narrowEntityPlural(raw);
  return plural && ENTITY_TYPE_BY_PLURAL[plural];
}
