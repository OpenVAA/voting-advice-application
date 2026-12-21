import { ENTITY_TYPE, removeDuplicates } from '@openvaa/data';
import { imputeParentAnswers, unwrapProxiedMatch } from '#lib/utils/matching/index.ts';
import { countAnswers } from './countAnswers';
import { Voter } from './voter';
import type { Id } from '@openvaa/core';
import type {
  AllianceNomination,
  AnyNominationVariant,
  AnyQuestionVariant,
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
 * @param algorithm - A getter returning the matching algorithm. Each cell reads it while computing, so a new algorithm, such as one with another distance metric, recomputes the cells that have been read.
 * @param minAnswers - A getter returning the minimum number of answers required to perform matching, default `1`
 * @param calcSubmatches - A getter returning the `entityType`s for which to calculate submatches, default `[]`
 * @param organizationMatchingMethod - A getter returning `matching.organizationMatching`. `'impute'` preimputes answers for `Nomination`s with children, `'answersOnly'` matches parents on their own answers, and `'none'` leaves organizations, factions and alliances unmatched: they are returned as plain nominations, without a score.
 * @param questionWeights - A getter returning the voter's validated question weights by question id, which weight the overall and the category distances. Empty or omitted, every question has weight 1.
 * @returns A reactive match tree value.
 */
export type MatchStateDeps = {
  answers: AnswerState;
  nominationsAndQuestions: () => NominationAndQuestionTree;
  algorithm: () => MatchingAlgorithm;
  minAnswers: () => number;
  calcSubmatches: () => Array<EntityType>;
  organizationMatchingMethod: () => AppSettings['matching']['organizationMatching'];
  questionWeights?: () => Readonly<Record<Id, number>>;
};

/**
 * The matches of every election and entity type, computed lazily: each election and entity type is its own cell, computed only when it is read and recomputed only when what it depends on changes.
 */
export type MatchState = {
  /** The whole match tree. Reading it computes every cell. */
  readonly value: MatchTree;
  /**
   * The matches of one election and entity type, computing only that cell, or `undefined` if the tree has no such section. Below the minimum number of answers, and for parent entities under `'none'`, the plain nominations.
   */
  get(electionId: Id, entityType: EntityType): Array<MaybeWrappedEntityVariant> | undefined;
  /** The entity types of an election in the tree's order, or `undefined` for an unknown election. Computes no matches. */
  entityTypes(electionId: Id): Array<EntityType> | undefined;
  /** How many of the section's opinion questions the voter has answered, or `undefined` for an unknown section. Computes no matches. */
  answerCount(electionId: Id, entityType: EntityType): number | undefined;
};

type Proxies = Array<MatchingProxy<AnyNominationVariant>>;

/**
 * The parent answers of one section imputed from its children. The imputation reads no voter answers, so it runs once per tree.
 */
class ImputationCell {
  #impute: () => Proxies;

  constructor(impute: () => Proxies) {
    this.#impute = impute;
  }

  #value = $derived.by(() => this.#impute());

  get value(): Proxies {
    return this.#value;
  }
}

/**
 * The matches of one election and entity type.
 */
class MatchCell {
  #deps: MatchStateDeps;
  #entityType: EntityType;
  #nominations: Array<AnyNominationVariant>;
  #questions: Array<AnyQuestionVariant>;
  #imputed: (() => Proxies) | undefined;

  /**
   * @param imputed - Returns the imputed proxies to match under `'impute'`; omitted for sections that are not imputed.
   */
  constructor({
    deps,
    entityType,
    nominations,
    questions,
    imputed
  }: {
    deps: MatchStateDeps;
    entityType: EntityType;
    nominations: Array<AnyNominationVariant>;
    questions: Array<AnyQuestionVariant>;
    imputed?: () => Proxies;
  }) {
    this.#deps = deps;
    this.#entityType = entityType;
    this.#nominations = nominations;
    this.#questions = questions;
    this.#imputed = imputed;
  }

  #value = $derived.by((): Array<MaybeWrappedEntityVariant> => {
    const entityType = this.#entityType;
    const nominations = this.#nominations;
    const questions = this.#questions;
    const currentAnswers = this.#deps.answers.answers;
    const minAns = this.#deps.minAnswers() ?? 1;
    const organizationMatching = this.#deps.organizationMatchingMethod();

    // If there are no applicable answers, just return the nominations.
    if (countAnswers({ questions, answers: currentAnswers }) < minAns) return nominations;

    // `none` means no organization matching: organizations, factions and alliances are listed without a score, like any entity type before the voter has answered enough questions.
    if (organizationMatching === 'none' && isParentType(entityType)) return nominations;

    if (!nominations.length) return [];

    // Get question categories for submatches if necessary
    const questionGroups = (this.#deps.calcSubmatches() ?? []).includes(entityType)
      ? removeDuplicates(questions.map((q) => q.category))
      : undefined;

    let proxies: Proxies | undefined;
    if (isParentType(entityType)) {
      switch (organizationMatching) {
        case 'impute':
          proxies = this.#imputed?.();
          break;
        case 'answersOnly':
          break;
        default:
          throw new Error(`Unsupported organization matching method: ${organizationMatching}`);
      }
    }

    const weights = this.#deps.questionWeights?.() ?? {};
    const questionWeights = Object.keys(weights).length ? { ...weights } : undefined;

    const matches = this.#deps.algorithm().match<AnyNominationVariant | MatchingProxy<AnyNominationVariant>>({
      questions,
      reference: new Voter(currentAnswers),
      // Use proxies in matching if available
      targets: proxies ?? nominations,
      options: { questionGroups, ...(questionWeights ? { questionWeights } : {}) }
    });

    // If we used proxies, unwrap them
    return (
      proxies ? matches.map((m) => unwrapProxiedMatch(m as Match<MatchingProxy<AnyNominationVariant>>)) : matches
    ) as Array<MaybeWrappedEntityVariant>;
  });

  get value(): Array<MaybeWrappedEntityVariant> {
    return this.#value;
  }
}

function isParentType(entityType: EntityType): boolean {
  return (
    entityType === ENTITY_TYPE.Organization || entityType === ENTITY_TYPE.Faction || entityType === ENTITY_TYPE.Alliance
  );
}

function cellKey(electionId: Id, entityType: EntityType): string {
  return `${electionId}:${entityType}`;
}

class MatchStateImpl implements MatchState {
  #deps: MatchStateDeps;

  constructor(deps: MatchStateDeps) {
    this.#deps = deps;
  }

  /**
   * The cells of the current tree, rebuilt only when the tree changes. A cell is created here and never on its first read: a `$derived` created inside the reaction that first reads it is not tracked by that reaction (see phase 226).
   */
  #cells = $derived.by(() => {
    const deps = this.#deps;
    const cells = new Map<string, MatchCell>();
    for (const [electionId, electionContent] of Object.entries(deps.nominationsAndQuestions())) {
      const entityTypes = Object.keys(electionContent) as Array<EntityType>;
      let organizationImputation: ImputationCell | undefined;

      for (const entityType of entityTypes) {
        const { nominations, opinionQuestions: questions } = electionContent[entityType]!;
        let imputed: (() => Proxies) | undefined;

        if (entityType === ENTITY_TYPE.Organization || entityType === ENTITY_TYPE.Faction) {
          const imputation = new ImputationCell(() =>
            imputeParentAnswers({
              nominations: nominations as Array<OrganizationNomination | FactionNomination>,
              questions
            })
          );
          // Faction proxies are not passed on: alliances aggregate at the organization level.
          if (entityType === ENTITY_TYPE.Organization) organizationImputation = imputation;
          imputed = () => imputation.value;
        } else if (entityType === ENTITY_TYPE.Alliance) {
          // Org-first: the alliance imputation reads its organizations' answers from the organization proxies only when the organization section precedes the alliance section in the tree, has nominations and has enough answers to be matched. Otherwise it gets no organization proxies and reads the organizations' own answers, which are usually missing, so the alliance scores degrade silently. See `imputeParentAnswers` for the cascading proxies.
          const organization = organizationImputation
            ? { imputation: organizationImputation, section: electionContent[ENTITY_TYPE.Organization]! }
            : undefined;
          function impute(childProxies: Map<Id, MatchingProxy<AnyNominationVariant>>): Proxies {
            return imputeParentAnswers({
              nominations: nominations as Array<AllianceNomination>,
              questions,
              childProxies
            });
          }
          const withOrganizations = organization
            ? new ImputationCell(() => impute(new Map(organization.imputation.value.map((p) => [p.target.id, p]))))
            : undefined;
          const withoutOrganizations = new ImputationCell(() => impute(new Map()));
          imputed = () =>
            withOrganizations &&
            organization!.section.nominations.length &&
            countAnswers({ questions: organization!.section.opinionQuestions, answers: deps.answers.answers }) >=
              (deps.minAnswers() ?? 1)
              ? withOrganizations.value
              : withoutOrganizations.value;
        }

        cells.set(
          cellKey(electionId, entityType),
          new MatchCell({ deps, entityType, nominations, questions, imputed })
        );
      }
    }
    return cells;
  });

  #value = $derived.by(() => {
    const tree: Partial<MatchTree> = {};
    for (const [electionId, electionContent] of Object.entries(this.#deps.nominationsAndQuestions())) {
      const electionMatches: Partial<Record<EntityType, Array<MaybeWrappedEntityVariant>>> = {};
      for (const entityType of Object.keys(electionContent) as Array<EntityType>)
        electionMatches[entityType] = this.#cells.get(cellKey(electionId, entityType))!.value;
      tree[electionId] = electionMatches;
    }
    return tree as MatchTree;
  });

  get value(): MatchTree {
    return this.#value;
  }

  get(electionId: Id, entityType: EntityType): Array<MaybeWrappedEntityVariant> | undefined {
    return this.#cells.get(cellKey(electionId, entityType))?.value;
  }

  entityTypes(electionId: Id): Array<EntityType> | undefined {
    const electionContent = this.#deps.nominationsAndQuestions()[electionId];
    return electionContent ? (Object.keys(electionContent) as Array<EntityType>) : undefined;
  }

  answerCount(electionId: Id, entityType: EntityType): number | undefined {
    const section = this.#deps.nominationsAndQuestions()[electionId]?.[entityType];
    return section
      ? countAnswers({ questions: section.opinionQuestions, answers: this.#deps.answers.answers })
      : undefined;
  }
}

export function matchState(deps: MatchStateDeps): MatchState {
  return new MatchStateImpl(deps);
}

/**
 * Contains the matches for each `Election` and each `EntityType`.
 */
export type MatchTree = SelectionTree<Array<MaybeWrappedEntityVariant>>;
