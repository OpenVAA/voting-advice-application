import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { SupportContextInput } from './collectContext';

/**
 * What an opener of the support dialog may pass: the failure the user asks about, the entity the request is about and an address to prefill the reply field with.
 */
export type SupportOpenInput = SupportContextInput & {
  /** The entity the request is about, sent as given; the server keeps it only for an editor of that entity. */
  entity?: { type: EntityType; id: string };
  /** An address to prefill the reply field with. */
  replyEmail?: string;
};

/**
 * The entity a page's route params or query name, in the shape the support form sends: a served entity type and a canonical uuid, both given, else none. The server keeps it only for an editor of that entity, so it is checked for its shape alone.
 * @param type - The `entityType` the page names.
 * @param id - The `entityId` the page names.
 * @returns The entity, or `undefined` when the two do not name one.
 */
export function supportEntityOf(
  type: string | null | undefined,
  id: string | null | undefined
): { type: ServedEntityType; id: string } | undefined {
  if (!type || !id || !isCanonicalUuid(id)) return undefined;
  return (SERVED_ENTITY_TYPES as ReadonlyArray<string>).includes(type)
    ? { type: type as ServedEntityType, id }
    : undefined;
}
