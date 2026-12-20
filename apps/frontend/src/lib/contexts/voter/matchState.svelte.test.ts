import {
  DataRoot,
  ENTITY_TYPE,
  OBJECT_TYPE,
  PreferenceOrderQuestion,
  QUESTION_CATEGORY_TYPE,
  QUESTION_TYPE,
  SingleChoiceOrdinalQuestion
} from '@openvaa/data';
import { DISTANCE_METRIC, Match, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { describe, expect, it, vi } from 'vitest';
import { countAnswers } from './countAnswers';
import { matchState } from './matchState.svelte';
import type { HasAnswers, Id } from '@openvaa/core';
import type { Answer, Answers, AnyNominationVariant, AnyQuestionVariant } from '@openvaa/data';
import type { AnswerState } from './answerState.type';
import type { NominationAndQuestionTree } from './nominationAndQuestionState.svelte';

type Method = AppSettings['matching']['organizationMatching'];

const question = { id: 'q1', category: { id: 'c1' }, normalizeValue: () => 0.5 } as unknown as AnyQuestionVariant;

function nominations(prefix: string): Array<AnyNominationVariant> {
  return [{ id: `${prefix}-1` }, { id: `${prefix}-2` }] as unknown as Array<AnyNominationVariant>;
}

/**
 * Build a match state over one election with a candidate, an organization, a faction and an alliance section, and a stub algorithm that tags every target it matches.
 */
function setup(method: Method) {
  const tree = {
    e1: {
      [ENTITY_TYPE.Candidate]: { infoQuestions: [], opinionQuestions: [question], nominations: nominations('ca') },
      [ENTITY_TYPE.Organization]: { infoQuestions: [], opinionQuestions: [question], nominations: nominations('or') },
      [ENTITY_TYPE.Faction]: { infoQuestions: [], opinionQuestions: [question], nominations: nominations('fa') },
      [ENTITY_TYPE.Alliance]: { infoQuestions: [], opinionQuestions: [question], nominations: nominations('al') }
    }
  } as unknown as NominationAndQuestionTree;
  const match = vi.fn(({ targets }: { targets: Array<unknown> }) =>
    targets.map((target) => ({ target, score: 50, matched: true }))
  );
  const state = matchState({
    answers: { answers: { q1: { value: 1 } } } as unknown as AnswerState,
    nominationsAndQuestions: () => tree,
    algorithm: { match } as unknown as MatchingAlgorithm,
    minAnswers: () => 1,
    calcSubmatches: () => [],
    organizationMatchingMethod: () => method
  });
  return { state, match };
}

function isMatch(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'matched' in value;
}

describe('matchState organizationMatching', () => {
  it("'none' leaves organizations, factions and alliances unmatched and still matches candidates", () => {
    const { state, match } = setup('none');
    const election = state.value.e1!;
    expect(election[ENTITY_TYPE.Candidate]!.every(isMatch)).toBe(true);
    for (const type of [ENTITY_TYPE.Organization, ENTITY_TYPE.Faction, ENTITY_TYPE.Alliance]) {
      expect(election[type]!.some(isMatch), `${type} must carry no match`).toBe(false);
      expect(election[type]).toHaveLength(2);
    }
    expect(match).toHaveBeenCalledTimes(1);
  });

  it("'answersOnly' matches the parent entities on their own answers", () => {
    const { state, match } = setup('answersOnly');
    const election = state.value.e1!;
    for (const type of [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Faction, ENTITY_TYPE.Alliance]) {
      expect(election[type]!.every(isMatch), `${type} must be matched`).toBe(true);
    }
    expect(match).toHaveBeenCalledTimes(4);
  });
});

/**
 * A voter's ranking moves the results through the real chain: real questions, the algorithm as the voter context builds it, and, for parties under `'impute'`, the Borda imputation of `imputeParentAnswers`. The nominations are minimal fakes with the shape the algorithm and the imputation read.
 */
describe('matchState with ranking questions', () => {
  const root = new DataRoot();
  const likert = new SingleChoiceOrdinalQuestion({
    root,
    data: {
      id: 'likert',
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      name: 'Agree?',
      categoryId: 'category',
      choices: [1, 2, 3, 4, 5].map((n) => ({ id: `l${n}`, label: String(n), normalizableValue: n }))
    }
  });
  const ranking = new PreferenceOrderQuestion({
    root,
    data: {
      id: 'ranking',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Rank',
      categoryId: 'category',
      choices: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id.toUpperCase() }))
    }
  });
  const VOTER_RANKING = ['a', 'b', 'c', 'd'];
  const REVERSED = ['d', 'c', 'b', 'a'];

  type StoredAnswers = Record<string, { value: unknown }>;

  /** A candidate nomination answering the voter's Likert answer and `rankingValue`. */
  function candidate(id: Id, rankingValue: Array<Id>) {
    const answers: StoredAnswers = { likert: { value: 'l4' }, ranking: { value: rankingValue } };
    return {
      id,
      answers,
      entity: {
        getAnswer: (question: AnyQuestionVariant) => question.ensureAnswer(answers[question.id] as Answer)
      }
    };
  }

  /** An organization nomination with no answers of its own, whose candidates are `candidates`. */
  function party(id: Id, candidates: Array<ReturnType<typeof candidate>>) {
    return {
      id,
      objectType: OBJECT_TYPE.OrganizationNomination,
      answers: {},
      hasFactions: false,
      candidateNominations: candidates,
      entity: { getAnswer: () => undefined }
    };
  }

  /** The scores of the matched nominations of `entityType`, by nomination id. */
  function scores(
    questions: Array<AnyQuestionVariant>,
    nominationsByType: Partial<Record<'candidate' | 'organization', Array<unknown>>>,
    entityType: 'candidate' | 'organization'
  ): Record<Id, number> {
    const tree = {
      e1: Object.fromEntries(
        Object.entries(nominationsByType).map(([type, nominations]) => [
          type,
          { infoQuestions: [], opinionQuestions: questions, nominations }
        ])
      )
    } as unknown as NominationAndQuestionTree;
    const state = matchState({
      answers: {
        answers: { likert: { value: 'l4' }, ranking: { value: VOTER_RANKING } }
      } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm: new MatchingAlgorithm({
        distanceMetric: DISTANCE_METRIC.Manhattan,
        missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
      }),
      minAnswers: () => 1,
      calcSubmatches: () => [],
      organizationMatchingMethod: () => 'impute'
    });
    const matches = state.value.e1![entityType] as unknown as Array<Match<HasAnswers & { id: Id }>>;
    expect(
      matches.every((match) => match instanceof Match),
      `every ${entityType} is matched`
    ).toBe(true);
    return Object.fromEntries(matches.map((match) => [match.target.id, match.score]));
  }

  it('scores a candidate who ranked as the voter above one who ranked in reverse', () => {
    const result = scores(
      [likert, ranking],
      { [ENTITY_TYPE.Candidate]: [candidate('X', VOTER_RANKING), candidate('Y', REVERSED)] },
      ENTITY_TYPE.Candidate
    );
    expect(result.X).toBeGreaterThan(result.Y);
  });

  it("scores a party by its candidates' imputed ranking under 'impute'", () => {
    const result = scores(
      [likert, ranking],
      {
        [ENTITY_TYPE.Organization]: [
          party('P1', [candidate('P1-1', VOTER_RANKING), candidate('P1-2', ['a', 'b'])]),
          party('P2', [candidate('P2-1', REVERSED), candidate('P2-2', REVERSED)])
        ]
      },
      ENTITY_TYPE.Organization
    );
    expect(result.P1).toBeGreaterThan(result.P2);
  });
});

describe('matchState question weights', () => {
  it('passes no questionWeights to the algorithm when there are no weights', () => {
    const tree = {
      e1: {
        [ENTITY_TYPE.Candidate]: { infoQuestions: [], opinionQuestions: [question], nominations: nominations('ca') }
      }
    } as unknown as NominationAndQuestionTree;
    const match = vi.fn(({ targets }: { targets: Array<unknown> }) =>
      targets.map((target) => ({ target, score: 50, matched: true }))
    );
    const state = matchState({
      answers: { answers: { q1: { value: 1 } } } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm: { match } as unknown as MatchingAlgorithm,
      minAnswers: () => 1,
      calcSubmatches: () => [],
      organizationMatchingMethod: () => 'answersOnly',
      questionWeights: () => ({})
    });
    expect(state.value.e1![ENTITY_TYPE.Candidate]).toHaveLength(2);
    expect(match).toHaveBeenCalledTimes(1);
    const { options } = match.mock.calls[0]![0] as unknown as { options: object };
    expect(options).toBeDefined();
    expect('questionWeights' in options).toBe(false);
  });

  const root = new DataRoot();
  root.provideQuestionData({
    categories: [{ id: 'category', name: 'Category', type: QUESTION_CATEGORY_TYPE.Opinion }],
    questions: ['q1', 'q2'].map((id) => ({
      id,
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      name: id,
      categoryId: 'category',
      choices: [1, 2, 3, 4, 5].map((n) => ({ id: `l${n}`, label: String(n), normalizableValue: n }))
    }))
  });
  const questions = [root.getQuestion('q1'), root.getQuestion('q2')] as Array<AnyQuestionVariant>;
  // The voter and the candidate agree on q1 and differ on q2.
  const voterAnswers = { q1: { value: 'l3' }, q2: { value: 'l5' } };
  const candidateAnswers: Record<string, Answer> = { q1: { value: 'l3' }, q2: { value: 'l3' } };
  const candidate = {
    id: 'X',
    answers: candidateAnswers,
    entity: { getAnswer: (q: AnyQuestionVariant) => q.ensureAnswer(candidateAnswers[q.id] as Answer) }
  };

  /**
   * Build a match state over one candidate with a real algorithm, reading the weights and the answers from `source`.
   */
  function weightedState(
    source: { weights: Record<Id, number>; answers: Record<Id, { value: unknown }> },
    minAnswers = 1
  ) {
    const tree = {
      e1: { [ENTITY_TYPE.Candidate]: { infoQuestions: [], opinionQuestions: questions, nominations: [candidate] } }
    } as unknown as NominationAndQuestionTree;
    return matchState({
      answers: {
        get answers() {
          return source.answers;
        }
      } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm: new MatchingAlgorithm({
        distanceMetric: DISTANCE_METRIC.Manhattan,
        missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
      }),
      minAnswers: () => minAnswers,
      calcSubmatches: () => [ENTITY_TYPE.Candidate],
      organizationMatchingMethod: () => 'impute',
      questionWeights: () => source.weights
    });
  }

  /** The candidate's match in `state`. */
  function candidateMatch(state: ReturnType<typeof weightedState>): Match<HasAnswers & { id: Id }> {
    const match = state.value.e1![ENTITY_TYPE.Candidate]![0];
    expect(match).toBeInstanceOf(Match);
    return match as unknown as Match<HasAnswers & { id: Id }>;
  }

  it('weights the overall and the category distance', () => {
    const unweighted = candidateMatch(weightedState({ weights: {}, answers: voterAnswers }));
    const weighted = candidateMatch(weightedState({ weights: { q2: 2 }, answers: voterAnswers }));
    expect(weighted.distance).toBeGreaterThan(unweighted.distance);
    expect(weighted.subMatches).toHaveLength(1);
    expect(weighted.subMatches![0]!.distance).toBeCloseTo(weighted.distance);
  });

  it('recomputes the matches when the weights change', () => {
    const source = $state({ weights: {} as Record<Id, number>, answers: voterAnswers });
    let state!: ReturnType<typeof weightedState>;
    const cleanup = $effect.root(() => {
      state = weightedState(source);
    });
    const before = candidateMatch(state).distance;
    source.weights = { q2: 0.5 };
    expect(candidateMatch(state).distance).toBeLessThan(before);
    cleanup();
  });

  it('does not count a weight on an unanswered question as an answer', () => {
    const state = weightedState({ weights: { q2: 2 }, answers: { q1: { value: 'l3' } } }, 2);
    expect(state.value.e1![ENTITY_TYPE.Candidate]![0]).not.toBeInstanceOf(Match);
    expect(countAnswers({ questions, answers: { q1: { value: 'l3' } } as Answers })).toBe(1);
  });
});
