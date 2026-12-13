import { DataRoot, MultipleChoiceCategoricalQuestion, QUESTION_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import {
  getEffectiveSelectionBounds,
  hasAuthoredSelectionBounds,
  isMultiChoiceCountValid
} from './multiChoiceValidity';

/**
 * Builds a multi-choice categorical question with `choiceCount` choices and the given selection bounds in its custom data.
 */
function makeQuestion({
  choiceCount,
  minSelections,
  maxSelections
}: {
  choiceCount: number;
  minSelections?: number | null;
  maxSelections?: number | null;
}): MultipleChoiceCategoricalQuestion {
  const customData: Record<string, unknown> = {};
  if (minSelections !== undefined) customData.minSelections = minSelections;
  if (maxSelections !== undefined) customData.maxSelections = maxSelections;
  return new MultipleChoiceCategoricalQuestion({
    data: {
      type: QUESTION_TYPE.MultipleChoiceCategorical,
      name: 'Multi',
      categoryId: 'category-1',
      id: 'question-multi',
      choices: Array.from({ length: choiceCount }, (_, i) => ({ id: `choice-${i + 1}`, label: `Choice ${i + 1}` })),
      customData
    },
    root: new DataRoot()
  });
}

describe('isMultiChoiceCountValid', () => {
  describe('explicit minSelections=2, maxSelections=3, choiceCount=5', () => {
    const question = makeQuestion({ minSelections: 2, maxSelections: 3, choiceCount: 5 });
    it.each([
      [0, false],
      [1, false],
      [2, true],
      [3, true],
      [4, false]
    ])('count %i → %s', (count, expected) => {
      expect(isMultiChoiceCountValid(question, count)).toBe(expected);
    });
  });

  describe('minSelections omitted (effective min defaults to 1)', () => {
    const question = makeQuestion({ maxSelections: 3, choiceCount: 5 });

    it('count 0 → false (zero selections is always invalid-as-unanswered)', () => {
      expect(isMultiChoiceCountValid(question, 0)).toBe(false);
    });

    it('count 1 → true', () => {
      expect(isMultiChoiceCountValid(question, 1)).toBe(true);
    });

    it('treats null minSelections identically to omitted', () => {
      const nullMin = makeQuestion({ minSelections: null, maxSelections: 3, choiceCount: 5 });
      expect(isMultiChoiceCountValid(nullMin, 0)).toBe(false);
      expect(isMultiChoiceCountValid(nullMin, 1)).toBe(true);
    });
  });

  describe('maxSelections omitted (effective max defaults to the choice count)', () => {
    const question = makeQuestion({ minSelections: 2, choiceCount: 5 });

    it('count === choice count → true', () => {
      expect(isMultiChoiceCountValid(question, 5)).toBe(true);
    });

    it('count > choice count → false', () => {
      expect(isMultiChoiceCountValid(question, 6)).toBe(false);
    });

    it('treats null maxSelections identically to omitted', () => {
      expect(isMultiChoiceCountValid(makeQuestion({ minSelections: 2, maxSelections: null, choiceCount: 5 }), 5)).toBe(
        true
      );
    });
  });

  describe('both omitted (any count in 1..choice count is valid)', () => {
    const question = makeQuestion({ choiceCount: 4 });

    it('count 0 → false', () => {
      expect(isMultiChoiceCountValid(question, 0)).toBe(false);
    });

    it.each([1, 2, 3, 4])('count %i → true', (count) => {
      expect(isMultiChoiceCountValid(question, count)).toBe(true);
    });

    it('count above the choice count → false', () => {
      expect(isMultiChoiceCountValid(question, 5)).toBe(false);
    });
  });

  describe('explicit minSelections=0 (an explicit zero must not lower the floor below 1)', () => {
    const question = makeQuestion({ minSelections: 0, maxSelections: 3, choiceCount: 5 });

    it('count 0 → false (zero selections is always invalid-as-unanswered, explicit zero included)', () => {
      expect(isMultiChoiceCountValid(question, 0)).toBe(false);
    });

    it('count 1 → true (within the effective maximum)', () => {
      expect(isMultiChoiceCountValid(question, 1)).toBe(true);
    });

    it('count above the effective maximum → false (the explicit zero does not touch the max derivation)', () => {
      expect(isMultiChoiceCountValid(question, 4)).toBe(false);
    });

    it('count 0 with both an explicit zero minimum and an omitted maximum → false', () => {
      expect(isMultiChoiceCountValid(makeQuestion({ minSelections: 0, choiceCount: 4 }), 0)).toBe(false);
    });
  });
});

describe('getEffectiveSelectionBounds', () => {
  it('clamps an explicitly authored zero minimum up to 1, so a label cannot advertise a floor the save gate refuses', () => {
    expect(getEffectiveSelectionBounds(makeQuestion({ minSelections: 0, maxSelections: 3, choiceCount: 5 }))).toEqual({
      effectiveMin: 1,
      effectiveMax: 3
    });
  });

  it('defaults an omitted minimum to 1 and an omitted maximum to the choice count', () => {
    expect(getEffectiveSelectionBounds(makeQuestion({ choiceCount: 4 }))).toEqual({ effectiveMin: 1, effectiveMax: 4 });
  });

  it('treats null identically to omitted on both bounds', () => {
    expect(
      getEffectiveSelectionBounds(makeQuestion({ minSelections: null, maxSelections: null, choiceCount: 4 }))
    ).toEqual({ effectiveMin: 1, effectiveMax: 4 });
  });

  it('passes authored bounds through unchanged when they are at or above the floor', () => {
    expect(getEffectiveSelectionBounds(makeQuestion({ minSelections: 2, maxSelections: 3, choiceCount: 5 }))).toEqual({
      effectiveMin: 2,
      effectiveMax: 3
    });
  });

  it('agrees with the validity gate at the floor, which is the reason both read one derivation', () => {
    const question = makeQuestion({ minSelections: 0, maxSelections: 3, choiceCount: 5 });
    const { effectiveMin } = getEffectiveSelectionBounds(question);
    expect(isMultiChoiceCountValid(question, effectiveMin)).toBe(true);
    expect(isMultiChoiceCountValid(question, effectiveMin - 1)).toBe(false);
  });
});

describe('hasAuthoredSelectionBounds', () => {
  it('is false when neither bound is authored', () => {
    expect(hasAuthoredSelectionBounds(makeQuestion({ choiceCount: 4 }))).toBe(false);
  });

  it('is false when both bounds are null', () => {
    expect(hasAuthoredSelectionBounds(makeQuestion({ minSelections: null, maxSelections: null, choiceCount: 4 }))).toBe(
      false
    );
  });

  it('is true when only the minimum is authored, an explicit zero included', () => {
    expect(hasAuthoredSelectionBounds(makeQuestion({ minSelections: 0, choiceCount: 4 }))).toBe(true);
  });

  it('is true when only the maximum is authored', () => {
    expect(hasAuthoredSelectionBounds(makeQuestion({ maxSelections: 2, choiceCount: 4 }))).toBe(true);
  });
});
