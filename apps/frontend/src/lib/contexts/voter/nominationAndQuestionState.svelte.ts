import { ENTITY_TYPE, QUESTION_CATEGORY_TYPE } from '@openvaa/data';
import type { Id } from '@openvaa/core';
import type {
  AnyNominationVariant,
  AnyQuestionVariant,
  Constituency,
  DataRoot,
  Election,
  EntityType,
  OrganizationNomination
} from '@openvaa/data';
import type { SelectionTree } from './selectionTree.type';

/**
 * What the nomination and question state reads, each through a getter so that a change reaches the tree.
 */
type NominationAndQuestionStateDeps = {
  /** The data root. */
  dataRoot: () => DataRoot;
  /** The selected constituencies. */
  constituencies: () => Array<Constituency> | undefined;
  /** The selected elections. */
  elections: () => Array<Election> | undefined;
  /** The entity types to include. Every type is included when the list is empty. */
  entityTypes: () => Array<EntityType>;
  /** The setting that names, by entity type, whose nominations are hidden while the entity lacks an answer to an opinion question asked of its type. The candidate key also removes such a candidate from its organization and its faction, and hides an organization that has candidates, directly or through its factions, only when every one of them is hidden. The organization key hides an organization for its own missing answers and decides nothing else. */
  hideIfMissingAnswers: () => AppSettings['entities']['hideIfMissingAnswers'];
};

class NominationAndQuestionStateImpl {
  #deps: NominationAndQuestionStateDeps;

  constructor(deps: NominationAndQuestionStateDeps) {
    this.#deps = deps;
  }

  #value = $derived.by(() => {
    const dr = this.#deps.dataRoot();
    const constits = this.#deps.constituencies();
    const elecs = this.#deps.elections();
    let types = this.#deps.entityTypes();
    const hideIfMissing = this.#deps.hideIfMissingAnswers();

    if (!dr || !elecs || !constits) return {} as NominationAndQuestionTree;
    if (!types?.length) types = Object.values(ENTITY_TYPE);
    const tree: Partial<NominationAndQuestionTree> = {};
    for (const election of elecs) {
      // A municipality and its parent region may both be selected for an election whose groups include both; the election resolves to the most specific of them, the municipality.
      const constituency = election.getMostSpecificConstituency(constits);
      if (!constituency) continue;

      let candidateNominationsWithMissingAnswers: Set<Id> | undefined;

      tree[election.id] = Object.fromEntries(
        types
          .map((entityType) => {
            let nominations = election.getNominations(entityType, constituency);
            // If there are no nominations for this entityType, we leave the whole leaf undefined
            if (!nominations.length) return [entityType, undefined];
            const infoQuestions = election.getQuestions({
              constituency,
              entityType,
              type: QUESTION_CATEGORY_TYPE.Info
            });
            const opinionQuestions = election.getQuestions({
              constituency,
              entityType,
              type: QUESTION_CATEGORY_TYPE.Opinion
            });
            // Check that the entities have answers to all opinion questions
            if (entityType === ENTITY_TYPE.Candidate && hideIfMissing?.candidate) {
              nominations = nominations.filter((n) => {
                const hasAllAnswers = answersEvery(n.entity, opinionQuestions);
                if (!hasAllAnswers) {
                  candidateNominationsWithMissingAnswers ??= new Set();
                  candidateNominationsWithMissingAnswers.add(n.id);
                }
                return hasAllAnswers;
              });
            }
            if (entityType === ENTITY_TYPE.Organization && hideIfMissing?.organization) {
              nominations = nominations.filter((n) => answersEvery(n.entity, opinionQuestions));
            }
            if (entityType === ENTITY_TYPE.Organization && hideIfMissing?.candidate) {
              // An organization's candidates are read from the election's candidate nominations, which the purge below leaves intact, so a recomputed tree drops the same organizations. They stand directly under the organization or under one of its factions, and an organization in an organization-only election has none; only an organization every one of whose candidates is hidden is dropped.
              const candidateNominations = election.getNominations(ENTITY_TYPE.Candidate, constituency);
              nominations = (nominations as Array<OrganizationNomination>).filter((organization) => {
                const candidateIds = candidateNominations
                  .filter(
                    (c) => c.parentNomination === organization || c.parentNomination?.parentNomination === organization
                  )
                  .map((c) => c.id);
                for (const parent of [organization, ...organization.factionNominations]) {
                  parent.data.candidateNominationIds = parent.data.candidateNominationIds?.filter(
                    (id) => !candidateNominationsWithMissingAnswers?.has(id)
                  );
                }
                return (
                  !candidateIds.length || !candidateIds.every((id) => candidateNominationsWithMissingAnswers?.has(id))
                );
              });
            }
            return [entityType, { nominations, infoQuestions, opinionQuestions }];
          })
          .filter(([, value]) => value)
      );
    }
    return tree as NominationAndQuestionTree;
  });

  get value(): NominationAndQuestionTree {
    return this.#value;
  }
}

/**
 * Whether an entity's saved answers answer every one of the questions, by each question's own `isAnswered`: the rule the Contestant App counts an entity's unanswered questions by.
 */
function answersEvery(entity: AnyNominationVariant['entity'], questions: Array<AnyQuestionVariant>): boolean {
  return questions.every((q) => q.isAnswered(entity.answers[q.id]));
}

/**
 * Create a reactive value that contains `Nomination`s, info and opinion `Question`s for each `Election` and each `EntityType` included in `entityTypes`. A nomination whose entity lacks an answer to an opinion question asked of its type is left out when `hideIfMissingAnswers` holds that type's key. It is used internally by the `VoterContext`.
 *
 * @param deps - The getters the tree is derived from: the data root, the selected constituencies and elections, the entity types to include and the `hideIfMissingAnswers` setting.
 * @returns A reactive nomination and question tree value.
 */
export function nominationAndQuestionState(deps: NominationAndQuestionStateDeps): {
  readonly value: NominationAndQuestionTree;
} {
  return new NominationAndQuestionStateImpl(deps);
}

/**
 * Contains the nominations, info and opinion questions for each `Election` and each `EntityType`.
 */
export type NominationAndQuestionTree = SelectionTree<{
  infoQuestions: Array<AnyQuestionVariant>;
  opinionQuestions: Array<AnyQuestionVariant>;
  nominations: Array<AnyNominationVariant>;
}>;

/**
 * The number of nominations of each election and entity type in a nomination and question tree, after the tree has left out the hidden ones. Computes no matches.
 * @param tree - The nomination and question tree.
 * @returns The counts by election id and entity type.
 */
export function nominationCountsOf(tree: NominationAndQuestionTree): {
  [electionId: Id]: Partial<Record<EntityType, number>>;
} {
  return Object.fromEntries(
    Object.entries(tree).map(([id, contents]) => [
      id,
      Object.fromEntries(Object.entries(contents).map(([type, { nominations }]) => [type, nominations.length]))
    ])
  );
}

/**
 * The elections that have nominations, in the order of `elections`.
 * @param elections - The selected elections.
 * @param available - Whether each election has nominations, by election id. A missing election has none.
 */
export function electionsWithNominationsOf(
  elections: Array<Election>,
  available: { [electionId: Id]: boolean }
): Array<Election> {
  return elections.filter((e) => available[e.id]);
}

/**
 * The election whose results are shown:
 *   1. the election the `electionTab` route segment names, when it is selected;
 *   2. without the segment, the only election with nominations, when exactly one has them;
 *   3. otherwise `undefined`.
 * @param tab - The `electionTab` route segment, if any.
 * @param selectedElections - The selected elections.
 * @param electionsWithNominations - The selected elections that have nominations.
 */
export function currentResultsElectionOf({
  tab,
  selectedElections,
  electionsWithNominations
}: {
  tab: string | undefined;
  selectedElections: Array<Election>;
  electionsWithNominations: Array<Election>;
}): Election | undefined {
  if (tab) return selectedElections.find((e) => e.id === tab);
  if (electionsWithNominations.length === 1) return electionsWithNominations[0];
  return undefined;
}
