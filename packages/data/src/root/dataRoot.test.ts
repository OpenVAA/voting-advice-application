import { describe, expect, test } from 'vitest';
import {
  DataRoot,
  DateQuestion,
  ENTITY_TYPE,
  MultipleChoiceCategoricalQuestion,
  NumberQuestion,
  PreferenceOrderQuestion,
  QUESTION_CATEGORY_TYPE,
  QUESTION_TYPE
} from '../internal';
import { ENTITY_NOMINATIONS, getTestData, getTestDataRoot, NOMINATION_COUNTS } from '../testUtils';
import type { AnyNominationVariant, EntityType } from '../internal';

/**
 * Some of `DataRoot`’s methods are in effect tested by `getDataRoot` or the object classes and will not be repeated here, e.g.:
 * - getEntity
 * - getNomination
 * - data provision methods
 * - text formatters
 */

const root = getTestDataRoot();

/** For accessing the protected children property */
class MockDataRoot extends DataRoot {
  get childrenObject() {
    return this.children;
  }
}
const mockRoot = new MockDataRoot({ data: getTestData() });

test('Should have array and id-based getters for all child collections', () => {
  for (const collection of Object.keys(mockRoot.childrenObject)) {
    expect(
      Array.isArray(Reflect.get(mockRoot, collection)),
      `To have a collection array getter for ${collection}`
    ).toBe(true);
    const singular = collection.endsWith('ies') ? `${collection.slice(0, -3)}y` : `${collection.slice(0, -1)}`;
    const byIdGetter = `get${singular.charAt(0).toUpperCase()}${singular.slice(1)}`;
    expect(typeof Reflect.get(mockRoot, byIdGetter), `To have id based object getter for ${collection}`).toBe(
      'function'
    );
  }
});

test('GetNomination should work', () => {
  // This test is a bit circular but we don't have any other easy way of getting the nomination ids
  const allNominations = Object.entries(mockRoot.childrenObject)
    .filter(([k]) => k.endsWith('Nominations'))
    .flatMap(([, v]) => [...v.values()]) as Array<AnyNominationVariant>;
  for (const { id, entityType } of allNominations) {
    expect(mockRoot.getNomination(entityType, id).id).toBe(id);
  }
});

test('GetNominationsForEntity should return the correct number of nominations', () => {
  for (const [type, counts] of Object.entries(ENTITY_NOMINATIONS)) {
    for (const [id, numNominations] of Object.entries(counts)) {
      const count = root.getNominationsForEntity({ type: type as EntityType, id })?.length;
      expect(count, `Nomination count for ${type} ${id}`).toBe(numNominations);
    }
  }
});

test('GetNominationsForConstituency should work', () => {
  for (const [electionId, eCounts] of Object.entries(NOMINATION_COUNTS)) {
    for (const [constituencyId, cCounts] of Object.entries(eCounts)) {
      for (const [type, count] of Object.entries(cCounts)) {
        expect(
          root.getNominationsForConstituency({
            electionId,
            // NOMINATION_COUNTS holds the counts for round 1
            electionRound: 1,
            constituencyId,
            type: type as EntityType
          })?.length,
          `To have the correct number of nominations for entity type ${type} in election ${electionId} and constituency ${constituencyId}`
        ).toEqual(count);
      }
    }
  }
});

describe('FindQuestions', () => {
  test('Should find questions', () => {
    const questions = root.findQuestions({
      type: QUESTION_CATEGORY_TYPE.Info, // Filter in those whose cateqgory is of type 'info'
      entityType: ENTITY_TYPE.Organization // Filter out those with entityType: 'candidate'
    });
    const ids = [1, 2, 6, 7].map((i) => `question-${i}`);
    expect(questions?.map((q) => q.id)).toEqual(ids);
  });
  test('Should exclude those where filter is different', () => {
    const questions = root.findQuestions({
      type: QUESTION_CATEGORY_TYPE.Opinion,
      constituencies: root.getConstituency('constituency-1-2') // question-10 has constituency filter 'constituency-1-1'
    });
    const ids = [8, 9, 11, 12, 13].map((i) => `question-${i}`);
    expect(questions?.map((q) => q.id)).toEqual(ids);
  });
  test('Should include questions where filter is not defined', () => {
    const questions = root.findQuestions({
      type: QUESTION_CATEGORY_TYPE.Opinion,
      entityType: ENTITY_TYPE.Candidate // No opinion question has an entityType filter
    });
    // Categories and questions with equal orders come in ascending id order
    const ids = [10, 8, 9, 11, 12, 13].map((i) => `question-${i}`);
    expect(questions?.map((q) => q.id)).toEqual(ids);
  });
  test('Should apply filters to categories', () => {
    const questions = root.findQuestions({
      type: QUESTION_CATEGORY_TYPE.Info,
      entityType: ENTITY_TYPE.Candidate // questionCategory-2 has an Organization entityType filter
    });
    const ids = [1, 2, 3, 4, 5].map((i) => `question-${i}`);
    expect(questions?.map((q) => q.id)).toEqual(ids);
  });
});

describe('questions', () => {
  function buildQuestionRoot(
    categories: Array<{ id: string; order: number }>,
    questions: Array<{ id: string; categoryId: string; order: number }>
  ): DataRoot {
    const questionRoot = new DataRoot();
    questionRoot.provideQuestionData({
      categories: categories.map((c) => ({ ...c, name: c.id })),
      questions: questions.map((q) => ({ ...q, type: QUESTION_TYPE.Text, name: q.id }))
    });
    return questionRoot;
  }

  test('Should order questions by their category first and their own order second', () => {
    const ordered = buildQuestionRoot(
      [
        { id: 'category-b', order: 1 },
        { id: 'category-a', order: 0 }
      ],
      [
        { id: 'question-b', categoryId: 'category-b', order: -5 },
        { id: 'question-a4', categoryId: 'category-a', order: 4 },
        { id: 'question-a3', categoryId: 'category-a', order: 3 }
      ]
    );
    expect(ordered.questions.map((q) => q.id)).toEqual(['question-a3', 'question-a4', 'question-b']);
  });

  test('Should break equal category and question orders by id', () => {
    const ordered = buildQuestionRoot(
      [
        { id: 'category-2', order: 0 },
        { id: 'category-1', order: 0 }
      ],
      [
        { id: 'question-2b', categoryId: 'category-2', order: 0 },
        { id: 'question-2a', categoryId: 'category-2', order: 0 },
        { id: 'question-1', categoryId: 'category-1', order: 7 }
      ]
    );
    expect(ordered.questions.map((q) => q.id)).toEqual(['question-1', 'question-2a', 'question-2b']);
  });
});

describe('formatAnswer', () => {
  // Get a copy, bc we set the locale
  const root = getTestDataRoot();
  root.locale = 'en-US';

  test('Should format number answer correctly', () => {
    const question = new NumberQuestion({
      data: {
        type: 'number',
        name: 'Percentage',
        categoryId: 'X',
        id: 'question-number',
        format: {
          style: 'percent'
        }
      },
      root
    });
    expect(
      root.formatAnswer({
        question,
        answer: { value: 0.5 }
      })
    ).toBe('50%');
  });

  test('Should format date answer correctly', () => {
    const question = new DateQuestion({
      data: {
        type: 'date',
        name: 'Date',
        categoryId: 'X',
        id: 'question-date',
        format: {
          year: '2-digit',
          month: 'long',
          day: '2-digit'
        }
      },
      root
    });
    expect(
      root.formatAnswer({
        question,
        answer: { value: new Date(2023, 9, 5) }
      })
    ).toBe('October 05, 23');
  });

  test('Should format multiple choice answer correctly', () => {
    const question = new MultipleChoiceCategoricalQuestion({
      data: {
        type: 'multipleChoiceCategorical',
        name: 'Multi',
        categoryId: 'X',
        id: 'question-multi',
        choices: [
          { id: 'choice-1', label: 'Choice 1' },
          { id: 'choice-2', label: '  Choice 2' },
          { id: 'choice-3', label: '  Choice 3  ' }
        ]
      },
      root
    });
    expect(
      root.formatAnswer({
        question,
        answer: { value: ['choice-3', 'choice-1', 'choice-2'] }
      })
    ).toBe('Choice 3, Choice 1, Choice 2');
  });

  test('Should format a ranking answer in rank order', () => {
    const question = new PreferenceOrderQuestion({
      data: {
        type: 'preferenceOrder',
        name: 'Ranking',
        categoryId: 'X',
        id: 'question-ranking',
        choices: [
          { id: 'choice-1', label: 'Choice 1' },
          { id: 'choice-2', label: '  Choice 2' },
          { id: 'choice-3', label: '  Choice 3  ' }
        ]
      },
      root
    });
    expect(root.formatAnswer({ question, answer: { value: ['choice-3', 'choice-1', 'choice-2'] } })).toBe(
      'Choice 3, Choice 1, Choice 2'
    );
    expect(root.formatAnswer({ question, answer: { value: ['choice-2'] } })).toBe('Choice 2');
    expect(root.formatAnswer({ question, answer: { value: ['gone', 'choice-1'] } })).toBe('Choice 1');
    expect(
      root.formatAnswer({ question, answer: { value: ['choice-3', 'choice-1', 'choice-2'] }, separator: ' > ' })
    ).toBe('Choice 3 > Choice 1 > Choice 2');
    expect(root.formatAnswer({ question, answer: { value: [] } })).toBe(root.formatAnswer({ question, answer: null }));
  });
});

describe('formatAnswer', () => {
  // Get a copy, bc we set the locale
  const root = getTestDataRoot();
  root.locale = 'en-US';

  test('Should format number answer correctly', () => {
    const question = new NumberQuestion({
      data: {
        type: 'number',
        name: 'Percentage',
        categoryId: 'X',
        id: 'question-number',
        format: {
          style: 'percent'
        }
      },
      root
    });
    expect(
      root.formatAnswer({
        question,
        answer: { value: 0.5 }
      })
    ).toBe('50%');
  });

  test('Should format date answer correctly', () => {
    const question = new DateQuestion({
      data: {
        type: 'date',
        name: 'Date',
        categoryId: 'X',
        id: 'question-date',
        format: {
          year: '2-digit',
          month: 'long',
          day: '2-digit'
        }
      },
      root
    });
    expect(
      root.formatAnswer({
        question,
        answer: { value: new Date(2023, 9, 5) }
      })
    ).toBe('October 05, 23');
  });

  test('Should format multiple choice answer correctly', () => {
    const question = new MultipleChoiceCategoricalQuestion({
      data: {
        type: 'multipleChoiceCategorical',
        name: 'Multi',
        categoryId: 'X',
        id: 'question-multi',
        choices: [
          { id: 'choice-1', label: 'Choice 1' },
          { id: 'choice-2', label: '  Choice 2' },
          { id: 'choice-3', label: '  Choice 3  ' }
        ]
      },
      root
    });
    expect(
      root.formatAnswer({
        question,
        answer: { value: ['choice-3', 'choice-1', 'choice-2'] }
      })
    ).toBe('Choice 3, Choice 1, Choice 2');
  });
});

describe('getCombinedElections', () => {
  test('Should returned combined elections for elections 2 and 3', () => {
    const parentElection = root.getElection('election-2');
    const childElection = root.getElection('election-3');
    const unrelatedElection = root.getElection('election-1');
    const expected = [
      unrelatedElection,
      {
        type: 'combined',
        elections: [parentElection, childElection],
        constituencyGroup: childElection.constituencyGroups[0]
      }
    ];
    const combined = root.getCombinedElections();
    expect(combined).toEqual(expected);
  });
  test('Should chain three combined elections', () => {
    // Make a copy, because we will edit the data
    const root = getTestDataRoot();
    const grandParentElection = root.getElection('election-1');
    // Remove 'constituencyGroup-2' from 'election-1' so that it can chain all the way through
    grandParentElection.data.constituencyGroupIds = ['constituencyGroup-1'];
    const parentElection = root.getElection('election-2');
    const childElection = root.getElection('election-3');
    const expected = [
      {
        type: 'combined',
        elections: [grandParentElection, parentElection, childElection],
        constituencyGroup: childElection.constituencyGroups[0]
      }
    ];
    const combined = root.getCombinedElections();
    expect(combined).toEqual(expected);
  });
});

describe('getElectionsHeldIn', () => {
  const election1 = root.getElection('election-1');
  const election2 = root.getElection('election-2');
  const election3 = root.getElection('election-3');
  test('Should return the elections held in a constituency', () => {
    const constituency = election1.constituencyGroups[1].constituencies[0];
    expect(root.getElectionsHeldIn([constituency])).toEqual([election1]);
  });
  test('Should return the elections held in any of the constituencies, in the order of the elections', () => {
    const constituencies = [
      election3.constituencyGroups[0].constituencies[0],
      election1.constituencyGroups[0].constituencies[0]
    ];
    const elections = root.getElectionsHeldIn(constituencies);
    expect(elections).toEqual(root.elections.filter((e) => e.isHeldIn(constituencies)));
    expect(elections).toEqual(expect.arrayContaining([election1, election3]));
  });
  test('Should choose only from the elections given', () => {
    const constituencies = [
      election3.constituencyGroups[0].constituencies[0],
      election1.constituencyGroups[0].constituencies[0]
    ];
    expect(root.getElectionsHeldIn(constituencies, [election2, election3])).toEqual(
      [election2, election3].filter((e) => e.isHeldIn(constituencies))
    );
    expect(root.getElectionsHeldIn(constituencies, [election1])).toEqual([election1]);
  });
  test('Should return an empty array when no election is held in the constituencies', () => {
    expect(root.getElectionsHeldIn([])).toEqual([]);
  });
});
