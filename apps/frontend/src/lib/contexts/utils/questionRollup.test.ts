import { log as appLog } from '@openvaa/app-shared';
import { ENTITY_TYPE, QUESTION_CATEGORY_TYPE } from '@openvaa/data';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { contestsOfNominations, rollUpQuestionCategories } from './questionRollup';
import type { Constituency, Election, QuestionCategoryType } from '@openvaa/data';
import type { ContestLookup, QuestionRollupTargets } from './questionRollup';

/**
 * Contract guard for the shared question-category rollup.
 *
 * `contestantContext.svelte.ts` and `voterContext.svelte.ts` both call the rollup, with three deliberate differences. This file pins the contract so the three differences stay parameterised instead of quietly collapsing into one caller's behaviour.
 *
 * What a wrong implementation would have produced. Dropping the entity-type scope from the applicable-question lookup (it is passed to two calls, and only one of them is the obvious one) would widen the contestant app's question set past its entity scope while the applicability check still looked correct — a silent over-disclosure with no type error and no failing route. Applying the question filter to only the opinion list would leave hidden informational questions rendering in the voter app. Losing the opinion-matchability guard would let a non-matchable question reach the matching algorithm, where it fails far from its cause. Returning `undefined` rather than four empty collections on an empty category set would crash both callers on cold entry, when the data root is legitimately empty for the first frames.
 *
 * The fixtures are plain objects shaped like the surface the rollup actually reads — the category collection, the applicability predicate, the applicable-question lookup, the category-type getters and the matchability flag — rather than instances of the real data model, so this stays a unit test of the rollup and not of `@openvaa/data`.
 */

type FakeQuestion = { id: string; isMatchable: boolean; hidden: boolean };

type FakeCategory = {
  id: string;
  isInfo: boolean;
  isOpinion: boolean;
  appliesTo(targets: QuestionRollupTargets): boolean;
  getApplicableQuestions(targets: QuestionRollupTargets): Array<FakeQuestion>;
};

/** Every targets object each category method was called with, so a test can prove which arguments reached which call. */
type CallLog = {
  appliesTo: Array<QuestionRollupTargets>;
  getApplicableQuestions: Array<QuestionRollupTargets>;
};

function newCallLog(): CallLog {
  return { appliesTo: [], getApplicableQuestions: [] };
}

function question({
  id,
  isMatchable = true,
  hidden = false
}: {
  id: string;
  isMatchable?: boolean;
  hidden?: boolean;
}): FakeQuestion {
  return { id, isMatchable, hidden };
}

/** The category-type getters of `QuestionCategory` for one type. */
function typeFlags(type: QuestionCategoryType): Pick<FakeCategory, 'isInfo' | 'isOpinion'> {
  return { isInfo: type === QUESTION_CATEGORY_TYPE.Info, isOpinion: type === QUESTION_CATEGORY_TYPE.Opinion };
}

function category({
  id,
  type,
  questions = [],
  applies = true,
  log
}: {
  id: string;
  type: QuestionCategoryType;
  questions?: Array<FakeQuestion>;
  applies?: boolean;
  log: CallLog;
}): FakeCategory {
  return {
    id,
    ...typeFlags(type),
    appliesTo(targets) {
      log.appliesTo.push(targets);
      return applies;
    },
    getApplicableQuestions(targets) {
      log.getApplicableQuestions.push(targets);
      return questions;
    }
  };
}

/** The voter app's difference: hidden questions are filtered out of BOTH question kinds. */
function notHidden(q: FakeQuestion): boolean {
  return !q.hidden;
}

describe('rollUpQuestionCategories', () => {
  test.each([
    [ENTITY_TYPE.Candidate, ['o-candidate', 'o-any'], ['i-candidate']],
    [ENTITY_TYPE.Organization, ['o-organization', 'o-any'], ['i-organization']]
  ] as const)(
    'returns a question addressed to one entity type for the %s scope alone, and an unscoped question for both',
    (entityType, expectedOpinion, expectedInfo) => {
      /** A category whose lookup answers by the scope it is handed, as the data model's does. */
      function scopedCategory({
        id,
        type,
        questions
      }: {
        id: string;
        type: QuestionCategoryType;
        questions: Array<FakeQuestion & { addressedTo?: string }>;
      }): FakeCategory {
        return {
          id,
          ...typeFlags(type),
          appliesTo: () => true,
          getApplicableQuestions: (targets) =>
            questions.filter((q) => !q.addressedTo || !targets.entityType || q.addressedTo === targets.entityType)
        };
      }
      const opinion = scopedCategory({
        id: 'opinion-1',
        type: QUESTION_CATEGORY_TYPE.Opinion,
        questions: [
          { ...question({ id: 'o-candidate' }), addressedTo: ENTITY_TYPE.Candidate },
          { ...question({ id: 'o-organization' }), addressedTo: ENTITY_TYPE.Organization },
          question({ id: 'o-any' })
        ]
      });
      const info = scopedCategory({
        id: 'info-1',
        type: QUESTION_CATEGORY_TYPE.Info,
        questions: [
          { ...question({ id: 'i-candidate' }), addressedTo: ENTITY_TYPE.Candidate },
          { ...question({ id: 'i-organization' }), addressedTo: ENTITY_TYPE.Organization }
        ]
      });

      const result = rollUpQuestionCategories({
        dataRoot: { questionCategories: [opinion, info] },
        elections: [],
        constituencies: [],
        entityType
      });

      expect(result.opinionQuestions.map((q) => q.id)).toEqual(expectedOpinion);
      expect(result.infoQuestions.map((q) => q.id)).toEqual(expectedInfo);
    }
  );

  test('drops a category that holds no question for the scope, and keeps it for the scope it holds one for', () => {
    const log = newCallLog();
    const candidatesOnly: FakeCategory = {
      ...category({ id: 'opinion-1', type: QUESTION_CATEGORY_TYPE.Opinion, log }),
      getApplicableQuestions: (targets) =>
        targets.entityType === ENTITY_TYPE.Candidate ? [question({ id: 'o-candidate' })] : []
    };

    const forOrganization = rollUpQuestionCategories({
      dataRoot: { questionCategories: [candidatesOnly] },
      elections: [],
      constituencies: [],
      entityType: ENTITY_TYPE.Organization
    });
    const forCandidate = rollUpQuestionCategories({
      dataRoot: { questionCategories: [candidatesOnly] },
      elections: [],
      constituencies: [],
      entityType: ENTITY_TYPE.Candidate
    });

    expect(forOrganization.opinionCategories).toEqual([]);
    expect(forOrganization.opinionQuestions).toEqual([]);
    expect(forCandidate.opinionCategories).toEqual([candidatesOnly]);
    expect(forCandidate.opinionQuestions.map((q) => q.id)).toEqual(['o-candidate']);
  });

  test('splits every applicable category into its informational and opinion groups', () => {
    const log = newCallLog();
    const info = category({
      id: 'info-1',
      type: QUESTION_CATEGORY_TYPE.Info,
      questions: [question({ id: 'i1' }), question({ id: 'i2' })],
      log
    });
    const opinion = category({
      id: 'opinion-1',
      type: QUESTION_CATEGORY_TYPE.Opinion,
      questions: [question({ id: 'o1' })],
      log
    });

    const result = rollUpQuestionCategories({
      dataRoot: { questionCategories: [info, opinion] },
      elections: [],
      constituencies: []
    });

    expect(result.infoCategories).toEqual([info]);
    expect(result.opinionCategories).toEqual([opinion]);
    expect(result.infoQuestions.map((q) => q.id)).toEqual(['i1', 'i2']);
    expect(result.opinionQuestions.map((q) => q.id)).toEqual(['o1']);
  });

  test('passes the entity-type scope into BOTH the applicability check and the applicable-question lookup', () => {
    const log = newCallLog();
    const opinion = category({
      id: 'opinion-1',
      type: QUESTION_CATEGORY_TYPE.Opinion,
      questions: [question({ id: 'o1' })],
      log
    });

    rollUpQuestionCategories({
      dataRoot: { questionCategories: [opinion] },
      elections: [],
      constituencies: [],
      entityType: ENTITY_TYPE.Candidate
    });

    // The scope reaching only `appliesTo` would still produce a plausible-looking category list, so both call logs are asserted, not just the first.
    expect(log.appliesTo.length).toBeGreaterThan(0);
    expect(log.getApplicableQuestions.length).toBeGreaterThan(0);
    for (const targets of [...log.appliesTo, ...log.getApplicableQuestions])
      expect(targets.entityType).toBe(ENTITY_TYPE.Candidate);
  });

  test('omits the entity-type scope when the caller supplies none', () => {
    const log = newCallLog();
    const opinion = category({
      id: 'opinion-1',
      type: QUESTION_CATEGORY_TYPE.Opinion,
      questions: [question({ id: 'o1' })],
      log
    });

    rollUpQuestionCategories({
      dataRoot: { questionCategories: [opinion] },
      elections: [],
      constituencies: []
    });

    for (const targets of [...log.appliesTo, ...log.getApplicableQuestions]) expect(targets.entityType).toBeUndefined();
  });

  test('excludes filtered questions from both the informational and the opinion lists', () => {
    const log = newCallLog();
    const info = category({
      id: 'info-1',
      type: QUESTION_CATEGORY_TYPE.Info,
      questions: [question({ id: 'i1' }), question({ id: 'i-hidden', hidden: true })],
      log
    });
    const opinion = category({
      id: 'opinion-1',
      type: QUESTION_CATEGORY_TYPE.Opinion,
      questions: [question({ id: 'o1' }), question({ id: 'o-hidden', hidden: true })],
      log
    });

    const result = rollUpQuestionCategories({
      dataRoot: { questionCategories: [info, opinion] },
      elections: [],
      constituencies: [],
      questionFilter: notHidden
    });

    expect(result.infoQuestions.map((q) => q.id)).toEqual(['i1']);
    expect(result.opinionQuestions.map((q) => q.id)).toEqual(['o1']);
  });

  test('excludes a category with no applicable questions entirely', () => {
    const log = newCallLog();
    const empty = category({ id: 'info-empty', type: QUESTION_CATEGORY_TYPE.Info, questions: [], log });
    const inapplicable = category({
      id: 'info-inapplicable',
      type: QUESTION_CATEGORY_TYPE.Info,
      questions: [question({ id: 'i1' })],
      applies: false,
      log
    });
    const kept = category({
      id: 'info-kept',
      type: QUESTION_CATEGORY_TYPE.Info,
      questions: [question({ id: 'i2' })],
      log
    });

    const result = rollUpQuestionCategories({
      dataRoot: { questionCategories: [empty, inapplicable, kept] },
      elections: [],
      constituencies: []
    });

    expect(result.infoCategories).toEqual([kept]);
    expect(result.opinionCategories).toEqual([]);
    expect(result.infoQuestions.map((q) => q.id)).toEqual(['i2']);
  });

  test('raises the server error when an opinion category holds a non-matchable question', () => {
    const log = newCallLog();
    const opinion = category({
      id: 'opinion-broken',
      type: QUESTION_CATEGORY_TYPE.Opinion,
      questions: [question({ id: 'o1' }), question({ id: 'o2', isMatchable: false })],
      log
    });

    // SvelteKit's `error()` throws an `HttpError`, which carries its text under `body.message` rather than under `message`, so `toThrow(/…/)` would see an empty string and pass for the wrong reason. Assert the status and the message shape explicitly instead.
    let thrown: unknown;
    try {
      rollUpQuestionCategories({
        dataRoot: { questionCategories: [opinion] },
        elections: [],
        constituencies: []
      });
    } catch (e) {
      thrown = e;
    }

    expect(thrown, 'the non-matchable opinion question was accepted silently').toBeDefined();
    expect(thrown).toMatchObject({
      status: 500,
      body: { message: 'Some opinion questions in category opinion-broken is not matchable.' }
    });
  });

  test('returns four empty collections for an empty category collection and raises nothing', () => {
    const result = rollUpQuestionCategories({
      dataRoot: { questionCategories: [] },
      elections: [],
      constituencies: []
    });

    expect(result.infoCategories).toEqual([]);
    expect(result.opinionCategories).toEqual([]);
    expect(result.infoQuestions).toEqual([]);
    expect(result.opinionQuestions).toEqual([]);
  });
});

describe('contestsOfNominations', () => {
  const electionA = { id: 'election-a' } as Election;
  const electionB = { id: 'election-b' } as Election;
  const constituencyA = { id: 'constituency-a' } as Constituency;

  /** A lookup that holds the given objects and throws for any other id, as a data root does. */
  function lookupOf(elections: Array<Election>, constituencies: Array<Constituency>): ContestLookup {
    function find<TObject extends { id: string }>(objects: Array<TObject>, id: string): TObject {
      const found = objects.find((o) => o.id === id);
      if (!found) throw new Error(`no such object: ${id}`);
      return found;
    }
    return {
      getElection: (id) => find(elections, id),
      getConstituency: (id) => find(constituencies, id)
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('resolves every id once, in the order the nominations name them', () => {
    const result = contestsOfNominations({
      dataRoot: lookupOf([electionA, electionB], [constituencyA]),
      nominations: [
        { electionId: 'election-b', constituencyId: 'constituency-a' },
        { electionId: 'election-a', constituencyId: 'constituency-a' },
        { electionId: 'election-b', constituencyId: 'constituency-a' }
      ]
    });

    expect(result).toEqual({ elections: [electionB, electionA], constituencies: [constituencyA], unresolved: false });
  });

  test('skips and logs an id the data root does not hold, and keeps the others', () => {
    const logged = vi.spyOn(appLog, 'error').mockImplementation(() => undefined);

    const result = contestsOfNominations({
      dataRoot: lookupOf([electionA], [constituencyA]),
      nominations: [
        { electionId: 'election-unknown', constituencyId: 'constituency-unknown' },
        { electionId: 'election-a', constituencyId: 'constituency-a' }
      ]
    });

    expect(result).toEqual({ elections: [electionA], constituencies: [constituencyA], unresolved: true });
    expect(logged).toHaveBeenCalledTimes(2);
  });
});
