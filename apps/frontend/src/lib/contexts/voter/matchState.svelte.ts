import { ENTITY_TYPE, removeDuplicates } from '@openvaa/data';
import { imputeParentAnswers, unwrapProxiedMatch } from '#lib/utils/matching/index.ts';
import { countAnswers } from './countAnswers';
import { Voter } from './voter';
import type { Id } from '@openvaa/core';
import type {
  AllianceNomination,
  AnyNominationVariant,
  EntityType,
  FactionNomination,
  OrganizationNomination
} from '@openvaa/data';
import type { Match, MatchingAlgorithm } from '@openvaa/matching';
import type { MatchingProxy } from '#lib/utils/matching/index.ts';
import type { AnswerState } from './answerState.type';
import type { NominationAndQuestionTree } from './nominationAndQuestionState.svelte';
import type { SelectionTree } from './selectionTree.type';

/**
 * Create a reactive value that contains `Match`es for each `Election` and each `EntityType` included in `entityTypes`.
 * @param answers - The answer store (reactive via getter)
 * @param nominationsAndQuestions - A getter returning `Nomination`s, info and opinion `Question`s for each `Election` and each `EntityType`
 * @param algorithm - The matching algorithm
 * @param minAnswers - A getter returning the minimum number of answers required to perform matching, default `1`
 * @param calcSubmatches - A getter returning the `entityType`s for which to calculate submatches, default `[]`
 * @param organizationMatchingMethod - A getter returning `matching.organizationMatching`. `'impute'` preimputes answers for `Nomination`s with children, `'answersOnly'` matches parents on their own answers, and `'none'` leaves organizations, factions and alliances unmatched: they are returned as plain nominations, without a score.
 * @param questionWeights - A getter returning the voter's validated question weights by question id, which weight the overall and the category distances. Empty or omitted, every question has weight 1.
 * @returns A reactive match tree value.
 */
type MatchStateDeps = {
  answers: AnswerState;
  nominationsAndQuestions: () => NominationAndQuestionTree;
  algorithm: MatchingAlgorithm;
  minAnswers: () => number;
  calcSubmatches: () => Array<EntityType>;
  organizationMatchingMethod: () => AppSettings['matching']['organizationMatching'];
  questionWeights?: () => Readonly<Record<Id, number>>;
};

class MatchStateImpl {
  #deps: MatchStateDeps;

  constructor(deps: MatchStateDeps) {
    this.#deps = deps;
  }

  #value = $derived.by(() => {
    const currentAnswers = this.#deps.answers.answers;
    const nq = this.#deps.nominationsAndQuestions();
    const minAns = this.#deps.minAnswers() ?? 1;
    const submatches = this.#deps.calcSubmatches() ?? [];
    const organizationMatching = this.#deps.organizationMatchingMethod();
    const weights = this.#deps.questionWeights?.() ?? {};
    const questionWeights = Object.keys(weights).length ? { ...weights } : undefined;

    const voter = new Voter(currentAnswers);
    const tree: Partial<MatchTree> = {};

    for (const [electionId, electionContent] of Object.entries(nq)) {
      const electionMatches: Record<EntityType, Array<MaybeWrappedEntityVariant>> = {} as never;
      // Cross-iteration org-proxy cache. Populated by the Org branch in Pass 1; consumed by the Alliance branch in Pass 2 via the imputeParentAnswers childProxies arg. Per the Org-first invariant documented in imputeParentAnswers.ts.
      const orgProxiesById = new Map<Id, MatchingProxy<AnyNominationVariant>>();

      for (const [entityType, { nominations, opinionQuestions: questions }] of Object.entries(electionContent)) {
        const numAnswers = countAnswers({ questions, answers: currentAnswers });
        // If there are no applicable answers, just return the nominations.
        if (numAnswers < minAns) {
          electionMatches[entityType as EntityType] = nominations;
          continue;
        }

        // `none` means no organization matching: organizations, factions and alliances are listed without a score, like any entity type before the voter has answered enough questions.
        if (
          organizationMatching === 'none' &&
          (entityType === ENTITY_TYPE.Organization ||
            entityType === ENTITY_TYPE.Faction ||
            entityType === ENTITY_TYPE.Alliance)
        ) {
          electionMatches[entityType as EntityType] = nominations;
          continue;
        }

        // If there are no nominations, return an empty array
        if (!nominations.length) {
          electionMatches[entityType as EntityType] = [];
          continue;
        }

        // Get question categories for submatches if necessary
        const questionGroups = submatches.includes(entityType as EntityType)
          ? removeDuplicates(questions.map((q) => q.category))
          : undefined;

        // Possibly impute parent entity answers
        let proxies: Array<MatchingProxy<AnyNominationVariant>> | undefined;
        if (entityType === ENTITY_TYPE.Organization || entityType === ENTITY_TYPE.Faction) {
          switch (organizationMatching) {
            case 'impute':
              proxies = imputeParentAnswers({
                nominations: nominations as Array<OrganizationNomination | FactionNomination>,
                questions
              });
              // Cache org proxies for the Alliance branch.
              // Faction proxies are NOT cached — alliances aggregate at the organization level.
              if (entityType === ENTITY_TYPE.Organization) {
                for (const p of proxies) orgProxiesById.set(p.target.id, p);
              }
              break;
            case 'answersOnly':
              break;
            default:
              throw new Error(`Unsupported organization matching method: ${organizationMatching}`);
          }
        } else if (entityType === ENTITY_TYPE.Alliance) {
          // Org-first invariant: this branch reads orgProxiesById which is populated by the Organization branch above. The default seed orders sections ['candidate', 'organization', 'alliance'] so Org runs before Alliance within each electionContent iteration. A customer override that listed alliance first would result in an empty orgProxiesById Map; the alliance pass would then fall back to entity-answer reads (which are null for alliances → no impute → match scores degrade silently).
          // See JSDoc on imputeParentAnswers for the broader cascading-proxy pattern.
          switch (organizationMatching) {
            case 'impute':
              proxies = imputeParentAnswers({
                nominations: nominations as Array<AllianceNomination>,
                questions,
                childProxies: orgProxiesById
              });
              break;
            case 'answersOnly':
              break;
            default:
              throw new Error(`Unsupported organization matching method: ${organizationMatching}`);
          }
        }

        const matches = this.#deps.algorithm.match<AnyNominationVariant | MatchingProxy<AnyNominationVariant>>({
          questions,
          reference: voter,
          // Use proxies in matching if available
          targets: proxies ?? nominations,
          options: { questionGroups, ...(questionWeights ? { questionWeights } : {}) }
        });

        // If we used proxies, unwrap them
        electionMatches[entityType as EntityType] = (
          proxies ? matches.map((m) => unwrapProxiedMatch(m as Match<MatchingProxy<AnyNominationVariant>>)) : matches
        ) as Array<MaybeWrappedEntityVariant>;
      }
      tree[electionId] = electionMatches;
    }
    return tree as MatchTree;
  });

  get value(): MatchTree {
    return this.#value;
  }
}

export function matchState(deps: MatchStateDeps): { readonly value: MatchTree } {
  return new MatchStateImpl(deps);
}

/**
 * Contains the matches for each `Election` and each `EntityType`.
 */
export type MatchTree = SelectionTree<Array<MaybeWrappedEntityVariant>>;
