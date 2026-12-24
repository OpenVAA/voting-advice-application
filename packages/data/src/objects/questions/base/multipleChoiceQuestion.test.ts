import crypto from 'crypto';
import { describe, expect, test } from 'vitest';
import {
  assertValidSelectionBounds,
  DataProvisionError,
  MISSING_VALUE,
  MultipleChoiceCategoricalQuestion,
  QUESTION_TYPE,
  selectionBoundsIssues,
  selectionBoundsRulesFor
} from '../../../internal';
import { getTestData, getTestDataRoot } from '../../../testUtils';

const root = getTestDataRoot();
const questionData = getTestData().questions.questions;

// We use a concrete subclass for easier testing.
const objData = questionData.find((q) => q.type === QUESTION_TYPE.MultipleChoiceCategorical);
if (!objData) throw new Error('Test setup error: Test data does not contain a MultipleChoiceCategorical question');

test('Should return choices based on ordered and allowDuplicates properties', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  expect(obj).toBeInstanceOf(MultipleChoiceCategoricalQuestion);
  const choices = obj.choices;
  const choiceIds = obj.choices.map((c) => c.id);
  const duplicateChoicesInDataOrder = choices.flatMap((c) => [c, c]);
  const duplicateChoiceIds = [...choiceIds, ...choiceIds];
  const reversedChoices = [...choices].reverse();
  const reversedChoiceIds = [...choiceIds].reverse();

  obj.data.allowDuplicates = false;
  obj.data.ordered = false;

  expect(obj.getChoices(reversedChoiceIds), 'To return choices in the original order').toEqual(choices);
  expect(obj.getChoices(duplicateChoiceIds), 'To remove duplicates').toEqual(choices);

  obj.data.allowDuplicates = true;
  expect(
    obj.getChoices(duplicateChoiceIds),
    'To allow duplicates if allowDuplicates = true and return them in the order they’re in the question data'
  ).toEqual(duplicateChoicesInDataOrder);

  obj.data.ordered = true;
  expect(obj.getChoices(duplicateChoiceIds), 'To ordered = true to override allowDuplicates').toEqual(choices);
  expect(obj.getChoices(reversedChoiceIds), 'To return choices in the order supplied if ordered = true').toEqual(
    reversedChoices
  );
});

test('Should assert value', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  expect(obj).toBeInstanceOf(MultipleChoiceCategoricalQuestion);
  const choiceIds = obj.choices.map((c) => c.id);

  obj.data.allowDuplicates = false;
  obj.data.ordered = false;
  expect(obj.ensureValue(choiceIds)).toEqual(choiceIds);
  expect(obj.ensureValue([...choiceIds, crypto.randomUUID()])).toEqual(MISSING_VALUE);
  expect(obj.ensureValue([...choiceIds, ...choiceIds]), 'To disallow duplicates').toEqual(MISSING_VALUE);

  obj.data.allowDuplicates = true;
  expect(obj.ensureValue([...choiceIds, ...choiceIds]), 'To allow duplicates').toEqual([...choiceIds, ...choiceIds]);
});

describe('selectionBoundsIssues', () => {
  test('accepts absent and valid bounds', () => {
    expect(selectionBoundsIssues()).toEqual([]);
    expect(selectionBoundsIssues(1, 3)).toEqual([]);
    expect(selectionBoundsIssues(2, 2, { choiceCount: 2 })).toEqual([]);
  });

  test('gives one issue per invalid bound, on its key', () => {
    expect(selectionBoundsIssues(1.5, 0)).toEqual([
      { code: 'notInteger', key: 'minSelections' },
      { code: 'belowLowest', key: 'maxSelections' }
    ]);
    expect(selectionBoundsIssues(0, 5, { choiceCount: 4 })).toEqual([
      { code: 'belowLowest', key: 'minSelections' },
      { code: 'aboveChoiceCount', key: 'maxSelections' }
    ]);
  });

  test('gives minAboveMax only when both bounds are otherwise valid', () => {
    expect(selectionBoundsIssues(3, 2)).toEqual([{ code: 'minAboveMax', key: 'minSelections' }]);
    expect(selectionBoundsIssues(3, 2.5)).toEqual([{ code: 'notInteger', key: 'maxSelections' }]);
  });

  test('applies the rules of each multiple-choice type', () => {
    const categorical = selectionBoundsRulesFor(QUESTION_TYPE.MultipleChoiceCategorical, 4);
    const ranking = selectionBoundsRulesFor(QUESTION_TYPE.PreferenceOrder, 4);
    expect(categorical).toEqual({ lowestMinSelections: 0 });
    expect(ranking).toEqual({ choiceCount: 4 });
    expect(selectionBoundsIssues(0, 9, categorical)).toEqual([]);
    expect(selectionBoundsIssues(0, 9, ranking)).toEqual([
      { code: 'belowLowest', key: 'minSelections' },
      { code: 'aboveChoiceCount', key: 'maxSelections' }
    ]);
  });

  test('assertValidSelectionBounds throws on the first issue', () => {
    expect(() => assertValidSelectionBounds(1, 3)).not.toThrow();
    expect(() => assertValidSelectionBounds(3, 2, { context: 'Q' })).toThrow(
      new DataProvisionError('Q: minSelections (3) exceeds maxSelections (2).')
    );
    expect(() => assertValidSelectionBounds(1, 5, { choiceCount: 4 })).toThrow(/exceeds the number of choices/);
  });
});
