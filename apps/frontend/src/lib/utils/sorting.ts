import { compareIds } from '@openvaa/core';
import { order } from '@openvaa/data';
import { unwrapEntity } from './entities';
import type { AnyEntityVariant, AnyNominationVariant, AnyQuestionVariant } from '@openvaa/data';

/**
 * Compare the election symbols of two `Nomination`s. If they are integer-like they will be compared as numbers else as strings.
 */
export function compareElectionSymbols(
  a: Pick<AnyNominationVariant, 'electionSymbol'>,
  b: Pick<AnyNominationVariant, 'electionSymbol'>,
  locale?: string
) {
  // If either is missing the election symbol, it will be sorted last
  if (!a.electionSymbol) {
    if (b.electionSymbol) return 1;
    return 0;
  } else if (!b.electionSymbol) return -1;
  const [aInt, bInt] = [parseInt(a.electionSymbol), parseInt(b.electionSymbol)];
  return `${aInt}` === a.electionSymbol && `${bInt}` === b.electionSymbol
    ? aInt - bInt
    : a.electionSymbol.localeCompare(b.electionSymbol, locale);
}

/**
 * Sort `Question`s by their category and own order.
 * TODO: This may deprecated in the future, if we extend `@openvaa/data` a bit.
 */
export function sortQuestions(questions: Array<AnyQuestionVariant>): Array<AnyQuestionVariant> {
  return questions.toSorted((a, b) => {
    const categoryOrder = order(a.category, b.category);
    if (categoryOrder !== 0) return categoryOrder;
    return order(a, b);
  });
}

/**
 * Build a comparator that orders items by their localized name, ignoring case and accents, and breaks ties by id.
 * @param locale - The locale whose collation to use.
 * @param nameOf - Returns the name to compare.
 * @param idOf - Returns the id that orders items with equal names. Without it, such items compare as equal.
 * @returns A comparator for `Array.prototype.sort` and `toSorted`.
 */
export function byName<TItem>(
  locale: string,
  nameOf: (item: TItem) => string,
  idOf?: (item: TItem) => string
): (a: TItem, b: TItem) => number {
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  return (a, b) => collator.compare(nameOf(a), nameOf(b)) || (idOf ? compareIds(idOf(a), idOf(b)) : 0);
}

/**
 * Build a comparator that orders items by their `order` first, so that an item with an explicit order comes before one whose order is `Infinity`, then by their localized name as `byName` does, and lastly by id.
 * @param locale - The locale whose collation orders the names.
 * @param nameOf - Returns the name to compare.
 * @param idOf - Returns the id that orders items with equal order and names. Without it, such items compare as equal.
 * @returns A comparator for `Array.prototype.sort` and `toSorted`.
 */
export function byOrderThenName<TItem extends { order: number }>(
  locale: string,
  nameOf: (item: TItem) => string,
  idOf?: (item: TItem) => string
): (a: TItem, b: TItem) => number {
  const compareNames = byName(locale, nameOf, idOf);
  return (a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : compareNames(a, b));
}

/**
 * Build a comparator for `MaybeWrappedEntity`s that orders them by `Match` value (desc), then `electionSymbol` (asc), then `name` (asc) and lastly id.
 * @param locale - The locale whose collation orders the election symbols and names.
 */
export function compareMaybeWrappedEntities(
  locale: string
): <TEntity extends MaybeWrappedEntityVariant>(a: TEntity, b: TEntity) => number {
  const compareNames = byName<AnyEntityVariant>(
    locale,
    (entity) => entity.name,
    (entity) => entity.id
  );
  return (a, b) => {
    const { match: matchA, nomination: nominationA, entity: entityA } = unwrapEntity(a);
    const { match: matchB, nomination: nominationB, entity: entityB } = unwrapEntity(b);
    let order = 0;
    // Compare matches
    if (matchA || matchB) {
      order = (matchB?.score ?? -Infinity) - (matchA?.score ?? -Infinity);
    }
    // Compare election symbols
    if (order === 0 && (nominationA || nominationB)) {
      if (nominationA && nominationB) order = compareElectionSymbols(nominationA, nominationB, locale);
      else order = nominationA ? -1 : 1;
    }
    if (order === 0) order = compareNames(entityA, entityB);
    return order;
  };
}

/**
 * Compare two `Date` objects or date strings.
 */
export function compareDates(a: Date | string, b: Date | string): number {
  const aTime = new Date(a).getTime();
  const bTime = new Date(b).getTime();
  return (isNaN(aTime) ? -Infinity : aTime) - (isNaN(bTime) ? -Infinity : bTime);
}
