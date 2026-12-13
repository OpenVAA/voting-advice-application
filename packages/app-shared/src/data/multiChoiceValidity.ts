import { getCustomData } from './getCustomData';
import type { MultipleChoiceCategoricalQuestion } from '@openvaa/data';

/**
 * The selection bounds of a multi-choice categorical question, read from its authored `minSelections` and `maxSelections` custom data and its choices.
 *
 * - `effectiveMin` is `minSelections ?? 1`, clamped so it never falls below 1: zero selections is always invalid-as-unanswered, whether `minSelections` is omitted, null or an explicitly authored zero.
 * - `effectiveMax` is `maxSelections ?? question.choices.length`.
 *
 * Both the saveability gate (`isMultiChoiceCountValid`) and any label that displays the bounds read this one derivation, so a label cannot advertise a floor the gate refuses.
 * @param question - The question whose bounds to read.
 */
export function getEffectiveSelectionBounds(question: MultipleChoiceCategoricalQuestion): {
  effectiveMin: number;
  effectiveMax: number;
} {
  const { minSelections, maxSelections } = getCustomData(question);
  return {
    effectiveMin: Math.max(minSelections ?? 1, 1),
    effectiveMax: maxSelections ?? question.choices.length
  };
}

/**
 * Whether the question's custom data authors `minSelections` or `maxSelections`, i.e. whether its bounds are anything other than the defaults.
 * @param question - The question to check.
 */
export function hasAuthoredSelectionBounds(question: MultipleChoiceCategoricalQuestion): boolean {
  const { minSelections, maxSelections } = getCustomData(question);
  return minSelections != null || maxSelections != null;
}

/**
 * Whether a selection of `count` choices is a saveable answer to the question: `count` falls inclusively within the bounds `getEffectiveSelectionBounds` returns.
 * @param question - The question being answered.
 * @param count - The number of selected choices.
 */
export function isMultiChoiceCountValid(question: MultipleChoiceCategoricalQuestion, count: number): boolean {
  const { effectiveMin, effectiveMax } = getEffectiveSelectionBounds(question);
  return count >= effectiveMin && count <= effectiveMax;
}
