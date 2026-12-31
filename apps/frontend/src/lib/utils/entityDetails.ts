import { ENTITY_TYPE } from '@openvaa/data';
import { unwrapEntity } from './entities';
import { findNomination } from './matches';
import type { EntityDetailsContent, ParentEntityDetailsContent } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyEntityVariant, DataRoot, EntityType } from '@openvaa/data';
import type { MatchTree } from '#lib/contexts/voter/matchState.svelte.ts';

/**
 * Get the entity to show in the entity details drawer.
 * The entity returned is either a `Match`, `Nomination` or `Entity` in this order of preference.
 * @param dataRoot - The `DataRoot` object
 * @param entityType - The type of the entity
 * @param entityId - The id of the entity
 * @param matches - The optional `MatchTree`
 * @param nominationId - The optional id of the `Nomination`.
 * @throws If any object cannot be found or if the entity corresponding to the nomination does not match `entityId`.
 */
export function getDrawerEntity({
  dataRoot,
  entityType,
  entityId,
  matches,
  nominationId
}: {
  dataRoot: DataRoot;
  entityType: EntityType;
  entityId: Id;
  matches?: MatchTree;
  nominationId?: Id;
}): MaybeWrappedEntityVariant {
  if (nominationId) {
    // Find the nomination in the matches, so we get the score. Note that target may be either a Match or a Nomination
    const target = matches
      ? findNomination({ matches, entityType, nominationId })?.match
      : dataRoot.getNomination(entityType, nominationId);
    if (!target) throw new Error(`Nomination of type ${entityType} with id ${nominationId} not found.`);
    // Make sure that the nomination matches the entity we are looking for
    const { entity: nakedEntity } = unwrapEntity<AnyEntityVariant>(target);
    if (nakedEntity.id !== entityId)
      throw new Error(`Nomination with ${nominationId} does not match that of entity ${entityId}.`);
    return target;
  }
  return dataRoot.getEntity(entityType, entityId);
}

/**
 * The contents to show of an entity of the given type, in the order of the project's `entityDetails.contents` setting. A type the setting names no contents for has defaults of its own.
 * @param options.appSettings - The project's settings.
 * @param options.entityType - The type of the entity.
 * @param options.excludeTabs - Contents to leave out. When nothing is left, `info` and `opinions` are returned. @default []
 */
export function entityContents({
  appSettings,
  entityType,
  excludeTabs = []
}: {
  appSettings: Pick<AppSettings, 'entityDetails'>;
  entityType: EntityType;
  excludeTabs?: ReadonlyArray<EntityContent>;
}): Array<EntityContent> {
  const configured: Partial<Record<EntityType, Array<EntityContent>>> = appSettings.entityDetails.contents;
  const contents = configured[entityType]?.length ? configured[entityType] : defaultContents(entityType);
  const shown = contents.filter((content) => !excludeTabs.includes(content));
  return shown.length ? shown : ['info', 'opinions'];
}

function defaultContents(entityType: EntityType): Array<EntityContent> {
  switch (entityType) {
    case ENTITY_TYPE.Alliance:
      return ['info', 'children'];
    case ENTITY_TYPE.Organization:
      return ['info', 'opinions', 'children'];
    default:
      return ['info', 'opinions'];
  }
}

type EntityContent = EntityDetailsContent | ParentEntityDetailsContent;
