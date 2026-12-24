import {
  DataRoot,
  ENTITY_TYPE,
  OBJECT_TYPE,
  PreferenceOrderQuestion,
  QUESTION_CATEGORY_TYPE,
  QUESTION_TYPE,
  SingleChoiceOrdinalQuestion
} from '@openvaa/data';
import { Match, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { imputeParentAnswers, toDistanceMetric } from '#lib/utils/matching/index.ts';
import { countAnswers } from './countAnswers';
import { matchState } from './matchState.svelte';
import { fixtureAlgorithm, fixtureQuestions, fixtureTree } from './matchState.testUtils';
import type { DistanceMetricName } from '@openvaa/app-shared';
import type { HasAnswers, Id } from '@openvaa/core';
import type { Answer, Answers, AnyNominationVariant, AnyQuestionVariant, EntityType } from '@openvaa/data';
import type * as MatchingUtils from '#lib/utils/matching/index.ts';
import type { AnswerState } from './answerState.type';
import type { MatchStateDeps, MatchTree } from './matchState.svelte';
import type { NominationAndQuestionTree } from './nominationAndQuestionState.svelte';

vi.mock('#lib/utils/matching/index.ts', async (importOriginal) => {
  const original = await importOriginal<typeof MatchingUtils>();
  return { ...original, imputeParentAnswers: vi.fn(original.imputeParentAnswers) };
});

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
    algorithm: () => ({ match }) as unknown as MatchingAlgorithm,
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
    const algorithm = fixtureAlgorithm();
    const state = matchState({
      answers: {
        answers: { likert: { value: 'l4' }, ranking: { value: VOTER_RANKING } }
      } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm: () => algorithm,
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
      algorithm: () => ({ match }) as unknown as MatchingAlgorithm,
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
    const algorithm = fixtureAlgorithm();
    return matchState({
      answers: {
        get answers() {
          return source.answers;
        }
      } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm: () => algorithm,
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

describe('matchState lazy cells', () => {
  const ANSWERS: Record<Id, { value: unknown }> = { q1: { value: 'l2' }, q2: { value: 'l4' }, q3: { value: 'l1' } };

  /** A match as its nomination id, score and submatch scores, or the bare id of an unmatched nomination. */
  type Row = Id | [Id, ...Array<number>];

  /** The rows of a section, in its order. */
  function rows(section: Array<MaybeWrappedEntityVariant> | undefined): Array<Row> {
    return (section ?? []).map((item) => {
      if (!(item instanceof Match)) return (item as unknown as { id: Id }).id;
      const { target, score, subMatches } = item as unknown as Match<HasAnswers & { id: Id }>;
      return [target.id, score, ...(subMatches ?? []).map((m) => m.score)];
    });
  }

  function deps({
    tree = fixtureTree(),
    answers = ANSWERS,
    method = 'impute',
    submatches = [],
    weights = {},
    algorithm = fixtureAlgorithm()
  }: {
    tree?: NominationAndQuestionTree;
    answers?: Record<Id, { value: unknown }>;
    method?: Method;
    submatches?: Array<EntityType>;
    weights?: Record<Id, number>;
    algorithm?: MatchingAlgorithm;
  } = {}): MatchStateDeps {
    return {
      answers: { answers } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm: () => algorithm,
      minAnswers: () => 2,
      calcSubmatches: () => submatches,
      organizationMatchingMethod: () => method,
      questionWeights: () => weights
    };
  }

  /** A match state over reactive answers and weights, with a spied algorithm. */
  function reactiveState(method: Method = 'impute') {
    const source = $state({
      answers: { ...ANSWERS } as Record<Id, { value: unknown }>,
      weights: {} as Record<Id, number>
    });
    const algorithm = fixtureAlgorithm();
    const match = vi.spyOn(algorithm, 'match');
    const d: MatchStateDeps = {
      ...deps({ method, algorithm }),
      answers: {
        get answers() {
          return source.answers;
        }
      } as unknown as AnswerState,
      questionWeights: () => source.weights
    };
    return { source, match, d };
  }

  const ANSWER_CHANGES: Array<Record<Id, { value: unknown }>> = [
    { q4: { value: 'l5' } },
    { q1: { value: 'l5' } },
    { q2: { value: 'l1' } }
  ];

  describe('ranks and scores each section', () => {
    const { Candidate, Organization, Alliance } = ENTITY_TYPE;
    const CANDIDATES: Array<Row> = [
      ['c6', 83, 75, 100],
      ['c4', 75, 63, 100],
      ['c2', 67, 75, 50],
      ['c3', 67, 63, 75],
      ['c5', 67, 75, 50],
      ['c1', 50, 63, 25]
    ];
    const IMPUTED_ORGANIZATIONS: Array<Row> = [
      ['p2', 67, 63, 75],
      ['p1', 50, 63, 25],
      ['p3', 50, 50, 50]
    ];
    // An alliance has no answers of its own, so without its organizations' imputed answers every distance is the missing-value penalty.
    const UNIMPUTED_ALLIANCES: Array<Row> = [
      ['a1', 17],
      ['a2', 17]
    ];

    // Submatches are calculated for candidates and organizations, not for alliances.
    const CASES: Array<{
      name: string;
      options: Parameters<typeof deps>[0];
      expected: Partial<Record<EntityType, Array<Row>>>;
    }> = [
      {
        name: "parents on their children's answers under 'impute'",
        options: { method: 'impute' },
        expected: {
          [Candidate]: CANDIDATES,
          [Organization]: IMPUTED_ORGANIZATIONS,
          [Alliance]: [
            ['a1', 50],
            ['a2', 50]
          ]
        }
      },
      {
        name: "parents on their own answers under 'answersOnly'",
        options: { method: 'answersOnly' },
        expected: {
          [Candidate]: CANDIDATES,
          [Organization]: [
            ['p1', 17, 25, 0],
            ['p2', 17, 25, 0],
            ['p3', 17, 25, 0]
          ],
          [Alliance]: UNIMPUTED_ALLIANCES
        }
      },
      {
        name: "no parents under 'none'",
        options: { method: 'none' },
        expected: {
          [Candidate]: CANDIDATES,
          [Organization]: ['p1', 'p2', 'p3'],
          [Alliance]: ['a1', 'a2']
        }
      },
      {
        name: 'nothing below the answer threshold',
        options: { answers: { q1: { value: 'l2' } } },
        expected: {
          [Candidate]: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'],
          [Organization]: ['p1', 'p2', 'p3'],
          [Alliance]: ['a1', 'a2']
        }
      },
      {
        name: 'with a question weight',
        options: { weights: { q2: 2 } },
        expected: {
          [Candidate]: [
            ['c6', 81, 75, 100],
            ['c3', 75, 75, 75],
            ['c4', 75, 67, 100],
            ['c5', 69, 75, 50],
            ['c2', 63, 67, 50],
            ['c1', 50, 58, 25]
          ],
          [Organization]: [
            ['p2', 75, 75, 75],
            ['p3', 56, 58, 50],
            ['p1', 50, 58, 25]
          ],
          [Alliance]: [
            ['a2', 56],
            ['a1', 50]
          ]
        }
      },
      {
        name: 'alliances without organization imputation when their section comes first',
        options: { tree: fixtureTree({ order: [Alliance, Organization] }) },
        expected: { [Alliance]: UNIMPUTED_ALLIANCES, [Organization]: IMPUTED_ORGANIZATIONS }
      },
      {
        name: 'alliances without organization imputation when the organizations are below the answer threshold',
        options: { tree: fixtureTree({ questionsByType: { [Organization]: [fixtureQuestions[3]!] } }) },
        expected: { [Candidate]: CANDIDATES, [Organization]: ['p1', 'p2', 'p3'], [Alliance]: UNIMPUTED_ALLIANCES }
      },
      {
        name: 'alliances without organization imputation when there are no organization nominations',
        options: { tree: fixtureTree({ emptyTypes: [Organization] }) },
        expected: { [Candidate]: CANDIDATES, [Organization]: [], [Alliance]: UNIMPUTED_ALLIANCES }
      }
    ];

    it.each(CASES)('$name', ({ options, expected }) => {
      const { value } = matchState(deps({ submatches: [Candidate, Organization], ...options }));
      // Entries, so that the order of the sections is compared too.
      expect(Object.entries(value.e1!).map(([type, section]) => [type, rows(section)])).toEqual(
        Object.entries(expected)
      );
    });

    it('keeps the elections of the tree apart', () => {
      const { value } = matchState(deps());
      expect(Object.keys(value)).toEqual(['e1', 'e2']);
      expect(Object.keys(value.e2!)).toEqual([Candidate]);
      expect(rows(value.e2![Candidate])).toEqual([
        ['c2', 67],
        ['c3', 67],
        ['c1', 50]
      ]);
    });
  });

  it('computes only the cell an effect reads, tracked from its first read', () => {
    const { source, match, d } = reactiveState();
    const seen: Array<Array<MaybeWrappedEntityVariant> | undefined> = [];
    const cleanup = $effect.root(() => {
      const state = matchState(d);
      $effect(() => {
        seen.push(state.get('e1', ENTITY_TYPE.Candidate));
      });
    });
    flushSync();
    expect(seen).toHaveLength(1);
    expect(match).toHaveBeenCalledTimes(1);
    for (const change of ANSWER_CHANGES) {
      source.answers = { ...source.answers, ...change };
      flushSync();
    }
    source.weights = { q2: 2 };
    flushSync();
    expect(match).toHaveBeenCalledTimes(5);
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
    expect(rows(seen.at(-1))).toEqual([
      ['c2', 65],
      ['c1', 55],
      ['c5', 50],
      ['c3', 45],
      ['c6', 40],
      ['c4', 35]
    ]);
    cleanup();
  });

  it('reads the entity types and the answer count without matching', () => {
    const { source, match, d } = reactiveState();
    const seen: Array<{ types: Array<EntityType> | undefined; count: number | undefined }> = [];
    const cleanup = $effect.root(() => {
      const state = matchState(d);
      $effect(() => {
        seen.push({ types: state.entityTypes('e1'), count: state.answerCount('e1', ENTITY_TYPE.Candidate) });
      });
    });
    flushSync();
    for (const change of ANSWER_CHANGES) {
      source.answers = { ...source.answers, ...change };
      flushSync();
      expect(seen.at(-1)!.count).toBe(
        countAnswers({ questions: fixtureQuestions, answers: source.answers as unknown as Answers })
      );
    }
    expect(match).not.toHaveBeenCalled();
    expect(seen.at(-1)!.types).toEqual([ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Alliance]);
    cleanup();
  });

  it('returns undefined for an unknown election', () => {
    const state = matchState(deps());
    expect(state.get('nope', ENTITY_TYPE.Candidate)).toBeUndefined();
    expect(state.entityTypes('nope')).toBeUndefined();
    expect(state.answerCount('nope', ENTITY_TYPE.Candidate)).toBeUndefined();
  });

  it('imputes the parent answers once per section across answer changes', () => {
    const { source, d } = reactiveState('impute');
    const impute = vi.mocked(imputeParentAnswers);
    impute.mockClear();
    let value: MatchTree | undefined;
    const cleanup = $effect.root(() => {
      const state = matchState(d);
      $effect(() => {
        value = state.value;
      });
    });
    flushSync();
    for (const change of ANSWER_CHANGES) {
      source.answers = { ...source.answers, ...change };
      flushSync();
    }
    // One organization section and one alliance section in `e1`.
    expect(impute).toHaveBeenCalledTimes(2);
    expect(rows(value!.e1![ENTITY_TYPE.Organization])).toEqual([
      ['p3', 63],
      ['p1', 50],
      ['p2', 50]
    ]);
    expect(rows(value!.e1![ENTITY_TYPE.Alliance])).toEqual([
      ['a2', 63],
      ['a1', 50]
    ]);
    cleanup();
  });
});

describe('matchState distance metric', () => {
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
  const voterAnswers = { q1: { value: 'l5' }, q2: { value: 'l5' } };

  /** A candidate nomination answering `q1` and `q2` with the choices `l<values[i]>`. */
  function candidate(id: Id, values: [number, number]) {
    const answers: Record<string, Answer> = { q1: { value: `l${values[0]}` }, q2: { value: `l${values[1]}` } };
    return {
      id,
      answers,
      entity: { getAnswer: (q: AnyQuestionVariant) => q.ensureAnswer(answers[q.id] as Answer) }
    };
  }

  const tree = {
    e1: {
      [ENTITY_TYPE.Candidate]: {
        infoQuestions: [],
        opinionQuestions: questions,
        nominations: [candidate('A', [5, 1]), candidate('B', [3, 3])]
      }
    }
  } as unknown as NominationAndQuestionTree;

  /** The algorithm the voter context builds for the metric `name`. */
  function algorithmFor(name: DistanceMetricName): MatchingAlgorithm {
    return new MatchingAlgorithm({
      distanceMetric: toDistanceMetric(name),
      missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
    });
  }

  function stateWith(algorithm: () => MatchingAlgorithm) {
    return matchState({
      answers: { answers: voterAnswers } as unknown as AnswerState,
      nominationsAndQuestions: () => tree,
      algorithm,
      minAnswers: () => 1,
      calcSubmatches: () => [],
      organizationMatchingMethod: () => 'impute'
    });
  }

  /** The rounded scores of the cell's matches by nomination id. */
  function scores(cell: Array<MaybeWrappedEntityVariant> | undefined): Record<Id, number> {
    return Object.fromEntries(
      (cell ?? []).map((m) => {
        expect(m).toBeInstanceOf(Match);
        const match = m as unknown as Match<HasAnswers & { id: Id }>;
        return [match.target.id, match.score];
      })
    );
  }

  it('scores the two candidates evenly under Manhattan', () => {
    const algorithm = algorithmFor('manhattan');
    expect(scores(stateWith(() => algorithm).get('e1', ENTITY_TYPE.Candidate))).toEqual({ A: 50, B: 50 });
  });

  it('scores the one large disagreement lower under Euclidean', () => {
    const algorithm = algorithmFor('euclidean');
    expect(scores(stateWith(() => algorithm).get('e1', ENTITY_TYPE.Candidate))).toEqual({ A: 29, B: 50 });
  });

  it('recomputes the same cell when the metric changes', () => {
    const setting = $state({ name: 'manhattan' as DistanceMetricName });
    const seen: Array<Record<Id, number>> = [];
    const cleanup = $effect.root(() => {
      const name = $derived(setting.name);
      const algorithm = $derived(algorithmFor(name));
      const state = stateWith(() => algorithm);
      $effect(() => {
        seen.push(scores(state.get('e1', ENTITY_TYPE.Candidate)));
      });
    });
    flushSync();
    setting.name = 'euclidean';
    flushSync();
    expect(seen).toEqual([
      { A: 50, B: 50 },
      { A: 29, B: 50 }
    ]);
    cleanup();
  });

  it('does not recompute a cell when the metric is set to the same name', () => {
    const match = vi.spyOn(MatchingAlgorithm.prototype, 'match');
    const setting = $state({ name: 'euclidean' as DistanceMetricName, other: 1 });
    const cleanup = $effect.root(() => {
      const name = $derived(setting.name);
      const algorithm = $derived(algorithmFor(name));
      const state = stateWith(() => algorithm);
      $effect(() => {
        state.get('e1', ENTITY_TYPE.Candidate);
      });
    });
    flushSync();
    expect(match).toHaveBeenCalledTimes(1);
    setting.name = 'euclidean';
    setting.other = 2;
    flushSync();
    expect(match).toHaveBeenCalledTimes(1);
    cleanup();
    match.mockRestore();
  });
});
