import { DataRoot, ENTITY_TYPE, OBJECT_TYPE, QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import type { Id } from '@openvaa/core';
import type { Answer, AnyQuestionVariant, EntityType } from '@openvaa/data';
import type { NominationAndQuestionTree } from './nominationAndQuestionState.svelte';

const root = new DataRoot();
root.provideQuestionData({
  categories: [
    { id: 'c1', name: 'C1', type: QUESTION_CATEGORY_TYPE.Opinion },
    { id: 'c2', name: 'C2', type: QUESTION_CATEGORY_TYPE.Opinion }
  ],
  questions: ['q1', 'q2', 'q3', 'q4'].map((id, i) => ({
    id,
    type: QUESTION_TYPE.SingleChoiceOrdinal,
    name: id,
    categoryId: i < 2 ? 'c1' : 'c2',
    choices: [1, 2, 3, 4, 5].map((n) => ({ id: `l${n}`, label: String(n), normalizableValue: n }))
  }))
});

/** The four opinion questions of the fixture: `q1` and `q2` in category `c1`, `q3` and `q4` in `c2`. */
export const fixtureQuestions = ['q1', 'q2', 'q3', 'q4'].map((id) => root.getQuestion(id)) as Array<AnyQuestionVariant>;

type StoredAnswers = Record<Id, Answer>;

/** A candidate nomination answering `q1`…`q4` with the choices `l<values[i]>`. */
function candidate(id: Id, values: Array<number>) {
  const answers: StoredAnswers = Object.fromEntries(values.map((v, i) => [`q${i + 1}`, { value: `l${v}` }]));
  return {
    id,
    objectType: OBJECT_TYPE.CandidateNomination,
    answers,
    entity: { getAnswer: (q: AnyQuestionVariant) => q.ensureAnswer(answers[q.id] as Answer) }
  };
}

/** An organization nomination with only `ownAnswers`, whose candidates are `candidates`. */
function party(id: Id, candidates: Array<ReturnType<typeof candidate>>, ownAnswers: StoredAnswers = {}) {
  return {
    id,
    objectType: OBJECT_TYPE.OrganizationNomination,
    answers: ownAnswers,
    hasFactions: false,
    candidateNominations: candidates,
    entity: {
      getAnswer: (q: AnyQuestionVariant) => (ownAnswers[q.id] ? q.ensureAnswer(ownAnswers[q.id]!) : undefined)
    }
  };
}

/** An alliance nomination with no answers of its own, whose organizations are `organizations`. */
function alliance(id: Id, organizations: Array<ReturnType<typeof party>>) {
  return {
    id,
    objectType: OBJECT_TYPE.AllianceNomination,
    answers: {},
    organizationNominations: organizations,
    entity: { getAnswer: () => undefined }
  };
}

const c1 = candidate('c1', [1, 2, 4, 5]);
const c2 = candidate('c2', [2, 2, 3, 5]);
const c3 = candidate('c3', [5, 4, 2, 1]);
const c4 = candidate('c4', [4, 5, 1, 1]);
const c5 = candidate('c5', [3, 3, 3, 3]);
const c6 = candidate('c6', [1, 5, 1, 5]);
const p1 = party('p1', [c1, c2]);
const p2 = party('p2', [c3, c4]);
const p3 = party('p3', [c5, c6], { q1: { value: 'l5' } });
const a1 = alliance('a1', [p1, p2]);
const a2 = alliance('a2', [p3]);

/** The nominations of each fixture section. */
const fixtureNominations: Partial<Record<EntityType, Array<unknown>>> = {
  [ENTITY_TYPE.Candidate]: [c1, c2, c3, c4, c5, c6],
  [ENTITY_TYPE.Organization]: [p1, p2, p3],
  [ENTITY_TYPE.Alliance]: [a1, a2]
};

/**
 * Build a two-election tree: `e1` has the sections of `order` in that order, `e2` only candidates. `questionsByType` overrides a section's opinion questions and `emptyTypes` empties a section's nominations.
 */
export function fixtureTree({
  order = [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Alliance],
  questionsByType = {},
  emptyTypes = []
}: {
  order?: Array<EntityType>;
  questionsByType?: Partial<Record<EntityType, Array<AnyQuestionVariant>>>;
  emptyTypes?: Array<EntityType>;
} = {}): NominationAndQuestionTree {
  return {
    e1: Object.fromEntries(
      order.map((type) => [
        type,
        {
          infoQuestions: [],
          opinionQuestions: questionsByType[type] ?? fixtureQuestions,
          nominations: emptyTypes.includes(type) ? [] : (fixtureNominations[type] ?? [])
        }
      ])
    ),
    e2: {
      [ENTITY_TYPE.Candidate]: {
        infoQuestions: [],
        opinionQuestions: fixtureQuestions,
        nominations: [c1, c2, c3]
      }
    }
  } as unknown as NominationAndQuestionTree;
}

/** The algorithm the voter context builds. */
export function fixtureAlgorithm(): MatchingAlgorithm {
  return new MatchingAlgorithm({
    distanceMetric: DISTANCE_METRIC.Manhattan,
    missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
  });
}
