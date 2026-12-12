/**
 * What came of a party or an alliance a nomination's editor asked for: the nomination's newest decided notice, and the sentence that says it. The nominations view shows it on the nomination's card.
 *
 * Tested in `parentNotice.test.ts`.
 */

import type { EntityNotice, EntityNotices, ServedEntityType } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { EntityNomination } from '#lib/api/base/dataWriter.type.ts';
import type { TranslationKey } from '#types/index.ts';

/** A decided notice of what came of a nomination's requested parent. */
export type ParentNotice = Extract<EntityNotice, { kind: 'parent' }>;

/** The key of a notice's sentence and the values put into it. */
export type ParentNoticeSentence = {
  key: TranslationKey;
  values: { party?: string; requested?: string };
};

/**
 * The sentence of a decided parent notice.
 *
 * An approved request, linked to a party or added as one (`details.created`), names the party the nomination stands under now, when it is the party the notice is about. Where it is not, the sentence says the request was accepted and names what was asked for. A rejection names what was asked for, and a removed party is not named, because it no longer exists.
 * @param notice - The notice.
 * @param nomination - The nomination the notice is about, with the parent it stands under now.
 * @param type - The type of the entity, whose sentences are used.
 * @returns The key of the sentence and its values.
 */
export function parentNoticeSentence(
  notice: ParentNotice,
  nomination: Pick<EntityNomination, 'parent'>,
  type: ServedEntityType
): ParentNoticeSentence {
  const { created, requested, parent_entity_id } = notice.details;
  const requestedName = requested ?? '';
  switch (notice.status) {
    case 'approved': {
      const parent = nomination.parent;
      const party = parent && parent.entityId === parent_entity_id ? parent.name || parent.shortName : undefined;
      const outcome = created ? 'created' : 'linked';
      return party
        ? { key: `contestantApp.nominations.parentNotice.${outcome}.${type}`, values: { party } }
        : { key: `contestantApp.nominations.parentNotice.accepted.${type}`, values: { requested: requestedName } };
    }
    case 'rejected':
      return { key: `contestantApp.nominations.parentNotice.rejected.${type}`, values: { requested: requestedName } };
    case 'removed':
      return { key: `contestantApp.nominations.parentNotice.removed.${type}`, values: {} };
  }
}

/**
 * The newest decided parent notice of one nomination.
 * @param notices - The entity's notices, or `undefined`.
 * @param nominationId - The nomination.
 * @returns The notice, or `undefined` when the nomination has none.
 */
export function parentNoticeOf(notices: EntityNotices | undefined, nominationId: Id): ParentNotice | undefined {
  let newest: ParentNotice | undefined;
  for (const notice of notices?.notices ?? []) {
    if (notice.kind !== 'parent' || notice.nomination_id !== nominationId) continue;
    if (!newest || notice.decided_at > newest.decided_at) newest = notice;
  }
  return newest;
}
