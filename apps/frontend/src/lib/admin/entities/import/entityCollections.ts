import { collectionsOf, ENTITY_FORMAT } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import type { EntityType } from '@openvaa/data';

/**
 * What the interchange format of entities says about its collections, in the forms that its import and export read.
 */

const COLLECTIONS = collectionsOf(ENTITY_FORMAT).map(([name, collection]) => ({
  name,
  type: collection.kind as EntityType,
  collection
}));

/** The type of the entities of each collection. */
export const ENTITY_TYPE_BY_COLLECTION: Readonly<Record<string, EntityType>> = Object.fromEntries(
  COLLECTIONS.map(({ name, type }) => [name, type])
);

/** The parents a nomination of each type of entity can name, by the key that names them. A faction stands under its own party, which its row tells. */
export const PARENT_KEYS: Readonly<Record<EntityType, ReadonlyArray<EntityType>>> = {
  [ENTITY_TYPE.Candidate]: parentKeysOf(ENTITY_TYPE.Candidate),
  [ENTITY_TYPE.Organization]: parentKeysOf(ENTITY_TYPE.Organization),
  [ENTITY_TYPE.Faction]: parentKeysOf(ENTITY_TYPE.Faction),
  [ENTITY_TYPE.Alliance]: parentKeysOf(ENTITY_TYPE.Alliance)
};

/** The collections whose entities have answers. */
export const ANSWER_COLLECTIONS: ReadonlyArray<string> = COLLECTIONS.filter(
  ({ collection }) => collection.answerKeys.length > 0
).map(({ name }) => name);

/** The members of a type's nominations that name an entity. */
function parentKeysOf(type: EntityType): ReadonlyArray<EntityType> {
  const { collection } = COLLECTIONS.find((each) => each.type === type)!;
  return Object.keys(collection.fields.nominations.members ?? {}).filter(isEntityType);
}

function isEntityType(key: string): key is EntityType {
  return (Object.values(ENTITY_TYPE) as ReadonlyArray<string>).includes(key);
}
