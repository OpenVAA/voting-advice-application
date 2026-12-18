import {
  DataRoot,
  ENTITY_TYPE,
  OBJECT_TYPE,
  PreferenceOrderQuestion,
  QUESTION_TYPE,
  SingleChoiceOrdinalQuestion
} from '@openvaa/data';
import { DISTANCE_METRIC, Match, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { describe, expect, it, vi } from 'vitest';
import { matchState } from './matchState.svelte';
import type { HasAnswers, Id } from '@openvaa/core';
import type { Answer, AnyNominationVariant, AnyQuestionVariant } from '@openvaa/data';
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
