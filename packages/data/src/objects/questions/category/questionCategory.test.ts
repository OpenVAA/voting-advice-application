import { describe, expect, test } from 'vitest';
import { DataRoot, ENTITY_TYPE, QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '../../../internal';
import { contentsMatch, getTestData, getTestDataRoot } from '../../../testUtils';
import type { Id, QuestionCategoryData } from '../../../internal';

const root = getTestDataRoot();
const categoryData = getTestData().questions.categories;
const questionData = getTestData().questions.questions;

test('Should have all questions', () => {
  const questionsByCategory: Record<Id, Array<Id>> = {};
  questionData.forEach(({ id, categoryId }) => {
    questionsByCategory[categoryId] ??= [];
    questionsByCategory[categoryId].push(id);
  });
  categoryData.forEach(({ id }) => {
    const obj = root.getQuestionCategory(id);
    expect(
      contentsMatch(
        obj!.questions.map((q) => q.id),
        questionsByCategory[id]
      ),
      'To have the same questions'
    ).toBe(true);
  });
});

test('GetApplicableQuestions should return applicable questions', () => {
  const category = root.getQuestionCategory('questionCategory-1');
  expect(category).toBeDefined();
  const questions = category.getApplicableQuestions({ entityType: ENTITY_TYPE.Organization });
  // Questions 1-5 belong to category 1 but 3-5 are only for candidates
  const ids = [1, 2].map((i) => `question-${i}`);
  expect(questions?.map((q) => q.id)).toEqual(ids);
});

/**
 * A root with two elections and one category holding one question, each with the filters given.
 */
function filteredRoot({
  category = {},
  question = {}
}: {
  category?: Partial<QuestionCategoryData>;
  question?: { electionIds?: Array<Id>; electionRounds?: Array<number>; constituencyIds?: Array<Id> };
}): DataRoot {
  const root = new DataRoot();
  root.provideConstituencyData({
    groups: [{ id: 'group-1', constituencyIds: ['constituency-1', 'constituency-2'] }],
    constituencies: [
      { id: 'constituency-1', name: 'Constituency 1' },
      { id: 'constituency-2', name: 'Constituency 2' }
    ]
  });
  root.provideElectionData([
    { id: 'election-1', name: 'Election 1', constituencyGroupIds: ['group-1'] },
    { id: 'election-2', name: 'Election 2', constituencyGroupIds: ['group-1'] }
  ]);
  root.provideQuestionData({
    categories: [{ id: 'category', name: 'Category', ...category }],
    questions: [{ id: 'question', type: QUESTION_TYPE.Text, categoryId: 'category', name: 'Question', ...question }]
  });
  return root;
}

describe('Category type', () => {
  test('Should default to opinion', () => {
    const category = filteredRoot({}).getQuestionCategory('category');
    expect(category.type).toBe(QUESTION_CATEGORY_TYPE.Opinion);
    expect(category.isOpinion).toBe(true);
    expect(category.isInfo).toBe(false);
  });
  test('Should tell an info category', () => {
    const category = filteredRoot({ category: { type: QUESTION_CATEGORY_TYPE.Info } }).getQuestionCategory('category');
    expect(category.isInfo).toBe(true);
    expect(category.isOpinion).toBe(false);
  });
  test('Should be found by type by the root', () => {
    const root = filteredRoot({});
    expect(root.getQuestionCategoriesByType(QUESTION_CATEGORY_TYPE.Opinion).map((c) => c.id)).toEqual(['category']);
    expect(root.getQuestionCategoriesByType(QUESTION_CATEGORY_TYPE.Info)).toEqual([]);
    expect(root.findQuestions({ type: QUESTION_CATEGORY_TYPE.Info, electionRounds: 1 })).toEqual([]);
  });
});

describe('GetApplicableQuestions with the category and question filters intersected', () => {
  test('Should match nothing when the category and question elections share none', () => {
    const root = filteredRoot({ category: { electionIds: ['election-1'] }, question: { electionIds: ['election-2'] } });
    const elections = [root.getElection('election-1'), root.getElection('election-2')];
    const category = root.getQuestionCategory('category');
    expect(category.appliesTo({ elections })).toBe(true);
    expect(category.getApplicableQuestions({ elections })).toEqual([]);
    expect(root.findQuestions({ elections })).toEqual([]);
  });
  test('Should match nothing when the category and question rounds share none, whatever the targets', () => {
    const root = filteredRoot({ category: { electionRounds: [1] }, question: { electionRounds: [2] } });
    expect(root.getQuestionCategory('category').getApplicableQuestions({ entityType: ENTITY_TYPE.Candidate })).toEqual(
      []
    );
  });
  test('Should match the targets against the intersection', () => {
    const root = filteredRoot({
      category: { electionIds: ['election-1', 'election-2'] },
      question: { electionIds: ['election-2'] }
    });
    const category = root.getQuestionCategory('category');
    expect(category.getApplicableQuestions({ elections: root.getElection('election-1') })).toEqual([]);
    expect(category.getApplicableQuestions({ elections: root.getElection('election-2') }).map((q) => q.id)).toEqual([
      'question'
    ]);
  });
  test('Should apply the category filter to a question without filters of its own', () => {
    const root = filteredRoot({ category: { constituencyIds: ['constituency-1'] } });
    const category = root.getQuestionCategory('category');
    expect(category.getApplicableQuestions({ constituencies: root.getConstituency('constituency-2') })).toEqual([]);
    expect(
      category.getApplicableQuestions({ constituencies: root.getConstituency('constituency-1') }).map((q) => q.id)
    ).toEqual(['question']);
  });
  test('Should not throw on an id the root does not hold', () => {
    const root = filteredRoot({ category: { electionIds: ['election-1', 'NOT_THERE'] } });
    const category = root.getQuestionCategory('category');
    expect(() => category.getApplicableQuestions({ elections: root.getElection('election-2') })).not.toThrow();
    expect(category.getApplicableQuestions({ elections: root.getElection('election-2') })).toEqual([]);
    expect(category.getApplicableQuestions({ elections: root.getElection('election-1') }).map((q) => q.id)).toEqual([
      'question'
    ]);
  });
});
