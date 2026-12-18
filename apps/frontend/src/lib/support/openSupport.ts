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
