import { ENTITY_TYPE } from '@openvaa/data';
import { isMatch } from '@openvaa/matching';
import { oneNominationPerEntity, unwrapEntity } from './entities';
import { compareMaybeWrappedEntities } from './sorting';
import type { Id } from '@openvaa/core';
import type {
  AllianceNomination,
  CandidateNomination,
  EntityType,
  OrganizationNomination,
  QuestionCategory
} from '@openvaa/data';
import type { Match } from '@openvaa/matching';
import type { MatchTree } from '#lib/contexts/voter/matchState.svelte.ts';

/**
 * The best matches of a list, best first.
 * @param matches - The ranked entities. Those without a match are left out.
 * @param numResults - The greatest number of matches to return.
 * @param locale - The locale whose collation breaks ties between equal matches.
 */
export function topMatches(
  matches: Array<MaybeWrappedEntityVariant>,
  numResults: number,
  locale: string
): Array<MaybeWrappedEntityVariant> {
  const ranked = matches.filter((m) => isMatch(m));
  if (!ranked.length) return [];
  const scores = ranked.map(scoreOf).toSorted((a, b) => b - a);
  const cutoff = scores[Math.min(numResults, scores.length) - 1];
  return ranked
    .filter((m) => scoreOf(m) >= cutoff)
    .toSorted(compareMaybeWrappedEntities(locale))
    .slice(0, numResults);
}

function scoreOf(match: MaybeWrappedEntityVariant): number {
  return unwrapEntity(match).match!.score;
}

/**
 * The entity with its present match, or as given when the match tree does not hold its nomination.
 * @param matches - The `MatchTree`
 * @param entity - The entity, possibly with the match it had before.
 */
export function currentMatch(matches: MatchTree, entity: MaybeWrappedEntityVariant): MaybeWrappedEntityVariant {
  const { entity: naked, nomination } = unwrapEntity(entity);
  if (!nomination) return entity;
  return findNomination({ matches, entityType: naked.type, nominationId: nomination.id })?.match ?? entity;
}

/**
 * Find a `Nomination` by its id in the match tree.
 * @param matches - The `MatchTree`
 * @param entityType - The type of the nominated entity.
 * @param nominationId - The id of the `Nomination` to find.
 * @returns The `MaybeWrappedEntityVariant` for the `Nomination`, its peers and the `Id` of the `Election`, or `undefined` if not found.
 */
export function findNomination({
  entityType,
  matches,
  nominationId
}: {
  entityType: EntityType;
  matches: MatchTree;
  nominationId: Id;
}):
  | {
      match: MaybeWrappedEntityVariant;
      peers: Array<MaybeWrappedEntityVariant>;
      electionId: Id;
    }
  | undefined {
  for (const [electionId, election] of Object.entries(matches)) {
    if (!election[entityType]) continue;
    for (const match of election[entityType]) {
      const { nomination } = unwrapEntity(match);
      if (nomination && nomination.id === nominationId) {
        return {
          match: match,
          peers: election[entityType],
          electionId
        };
      }
    }
  }
  return undefined;
}

/**
 * A utility function to find the `CandidateNomination`s of an `OrganizationNomination`, including those on its factions, in the match tree. A candidate nominated both directly and on a faction is found once.
 * @param matches - The possible `MatchTree`.
 * @param nomination - The `OrganizationNomination` whose children to find.
 * @param locale - The locale whose collation breaks ties between equal matches.
 * @returns An array of `CandidateNomination` matches or the non-matched `CandidateNomination`s if matches are not found for all of the candidates.
 */
export function findCandidateNominations({
  matches,
  nomination,
  locale
}: {
  matches?: MatchTree;
  nomination: OrganizationNomination;
  locale: string;
}): Array<CandidateNomination | Match<CandidateNomination, QuestionCategory>> {
  const compare = compareMaybeWrappedEntities(locale);
  const candidateNominations = oneNominationPerEntity(nomination.allCandidateNominations);
  if (!matches) return candidateNominations.sort(compare);

  // Try to find matches for all of the candidateNominations
  const candidateMatches = candidateNominations
    .map(
      ({ id }) =>
        findNomination({
          matches,
          entityType: ENTITY_TYPE.Candidate,
          nominationId: id
        })?.match
    )
    .filter((n) => n != null)
    .sort(compare);

  return candidateMatches as Array<Match<CandidateNomination, QuestionCategory>>;

  // // Use the matches only if these are found for all nominations if (candidateMatches.length === candidateNominations.length)
  //   return candidateMatches as Array<Match<CandidateNomination, QuestionCategory>>;
  // return candidateNominations.sort(compare);
}

/**
 * A utility function to find the `OrganizationNomination`s for an `AllianceNomination` in the match tree.
 * Mirror of {@link findCandidateNominations} one level up the parent hierarchy: an alliance's "children" are its member organization-nominations.
 * @param matches - The possible `MatchTree`.
 * @param nomination - The `AllianceNomination` whose member organization-nominations to find.
 * @param locale - The locale whose collation breaks ties between equal matches.
 * @returns An array of `OrganizationNomination` matches; falls back to the non-matched `OrganizationNomination`s sorted by `compareMaybeWrappedEntities` if matches are not found for all member orgs.
 */
export function findOrganizationNominations({
  matches,
  nomination: { organizationNominations },
  locale
}: {
  matches?: MatchTree;
  nomination: AllianceNomination;
  locale: string;
}): Array<OrganizationNomination | Match<OrganizationNomination, QuestionCategory>> {
  const compare = compareMaybeWrappedEntities(locale);
  if (!matches) return organizationNominations.sort(compare);

  const orgMatches = organizationNominations
    .map(
      ({ id }) =>
        findNomination({
          matches,
          entityType: ENTITY_TYPE.Organization,
          nominationId: id
        })?.match
    )
    .filter((n) => n != null)
    .sort(compare);

  return orgMatches as Array<Match<OrganizationNomination, QuestionCategory>>;
}
