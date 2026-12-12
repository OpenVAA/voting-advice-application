import { isSelectionCountWithinBounds } from '@openvaa/data';
import type { MultipleChoiceCategoricalQuestion, PreferenceOrderQuestion } from '@openvaa/data';

/**
 * A question whose answer selects or ranks a bounded number of its choices.
 */
export type SelectionBoundedQuestion = MultipleChoiceCategoricalQuestion | PreferenceOrderQuestion;

/**
 * The selection bounds of a multiple-choice or preference-order question: its `effectiveMinSelections` and `effectiveMaxSelections`, which the data model derives from the `minSelections` and `maxSelections` set in its data, its choices and its type's defaults.
 *
 * - A multiple-choice question's `effectiveMin` never falls below 1: zero selections is always invalid-as-unanswered, whether `minSelections` is omitted, null or an explicitly set zero.
 * - A preference-order question with neither bound set takes a ranking of every choice.
 *
 * Both the saveability gate (`isMultiChoiceCountValid`) and any label that displays the bounds read this one derivation, so a label cannot advertise a floor the gate refuses.
 * @param question - The question whose bounds to read.
 */
export function getEffectiveSelectionBounds(question: SelectionBoundedQuestion): {
  effectiveMin: number;
  effectiveMax: number;
} {
  return {
    effectiveMin: question.effectiveMinSelections,
    effectiveMax: question.effectiveMaxSelections
  };
}

/**
 * Whether the question's data sets `minSelections` or `maxSelections`, i.e. whether its bounds are anything other than its type's defaults.
 * @param question - The question to check.
 */
export function hasAuthoredSelectionBounds(question: SelectionBoundedQuestion): boolean {
  return question.minSelections != null || question.maxSelections != null;
}

/**
 * Whether a selection or ranking of `count` choices is a saveable answer to the question: `count` falls inclusively within the bounds `getEffectiveSelectionBounds` returns.
 * @param question - The question being answered.
 * @param count - The number of selected or ranked choices.
 */
export function isMultiChoiceCountValid(question: SelectionBoundedQuestion, count: number): boolean {
  const { effectiveMin, effectiveMax } = getEffectiveSelectionBounds(question);
  return isSelectionCountWithinBounds(count, { min: effectiveMin, max: effectiveMax });
}
