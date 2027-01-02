import { isEntity, isNomination } from '@openvaa/data';
import { isMatch } from '@openvaa/matching';
import type { Id, MaybeWrappedEntity } from '@openvaa/core';
import type { AnyEntityVariant, AnyNominationVariant, NominationVariant } from '@openvaa/data';
import type { Match } from '@openvaa/matching';

/**
 * Keep the first nomination of each entity, where the nominations stand for the entities: a candidate can be nominated both directly under a party and under one of its factions.
 */
export function oneNominationPerEntity<TNomination extends AnyNominationVariant>(
  nominations: ReadonlyArray<TNomination>
): Array<TNomination> {
  const seen = new Set<TNomination['entity']>();
  return nominations.filter(({ entity }) => !seen.has(entity) && seen.add(entity));
}

/**
 * Whether the object is an entity, a nomination or a match of either, and not a plain object with some of an entity's properties.
 */
export function isWrappedOrEntity(obj: unknown): obj is MaybeWrappedEntityVariant {
  return isMatch(obj) || isNomination(obj) || isEntity(obj);
}

/**
 * Parse a `MaybeWrappedEntity` into `Entity` and possible `Match` and `Nomination`.
 */
export function unwrapEntity<TEntity extends AnyEntityVariant>(
  maybeWrapped: MaybeWrappedEntity<TEntity>
): UnwrappedEntity<TEntity> {
  const out: Partial<UnwrappedEntity<TEntity>> = {};
  if (isMatch<TEntity | NominationVariant[TEntity['type']]>(maybeWrapped)) {
    out.match = maybeWrapped;
    maybeWrapped = maybeWrapped.target as TEntity;
  }
  if (isNomination(maybeWrapped)) {
    out.nomination = maybeWrapped as NominationVariant[TEntity['type']];
    maybeWrapped = maybeWrapped.entity as TEntity;
  }
  out.entity = maybeWrapped as TEntity;
  return out as UnwrappedEntity<TEntity>;
}

/**
 * The id that tells a listed item from the others: that of its nomination, or of the entity itself without one.
 */
export function nominationOrEntityId(item: MaybeWrappedEntityVariant): Id {
  const { entity, nomination } = unwrapEntity(item);
  return nomination?.id ?? entity.id;
}

export type UnwrappedEntity<TEntity extends AnyEntityVariant = AnyEntityVariant> = {
  entity: TEntity;
  nomination?: NominationVariant[TEntity['type']];
  match?: Match<TEntity | NominationVariant[TEntity['type']]>;
};
