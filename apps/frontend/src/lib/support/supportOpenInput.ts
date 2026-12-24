import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { SupportContextInput } from './collectContext';

/**
 * What an opener of the support dialog may pass: the failure the user asks about, the entity the request is about and an address to prefill the reply field with.
 */
export type SupportOpenInput = SupportContextInput & {
  /**
   * The entity the request is about, e.g. the contestant's entity the page names. It is sent as given; the server keeps it only for an editor of that entity.
   */
  entity?: { type: EntityType; id: string };
  /**
   * An address to prefill the reply field with. @default the signed-in user's address, when the page knows it
   */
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
  return type && id && isServedEntityType(type) && isCanonicalUuid(id) ? { type, id } : undefined;
}
