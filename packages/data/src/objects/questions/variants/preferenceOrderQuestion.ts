import {
  ensureArray,
  ensureString,
  ensureUnique,
  getDefaultSelectionBounds,
  isMissingValue,
  MISSING_VALUE,
  MultipleChoiceQuestion,
  normalizePreferenceOrder,
  OBJECT_TYPE,
  preferenceOrderDimensions,
  QUESTION_TYPE,
  selectionBoundsRulesFor
} from '../../../internal';
import type {
  AnswerValue,
  CoordinateOrMissing,
  DataAccessor,
  MissingValue,
  PreferenceOrderQuestionData,
  SelectionBoundsRules
} from '../../../internal';

/**
 * A matchable question whose answer ranks the question's choices in order of preference, best first. The answer is an array of choice ids and may rank only some of the choices.
 * NB. Matching compares the relative order of every pair of choices, with unranked choices tied below every ranked one.
 * When the data sets neither `minSelections` nor `maxSelections`, a valid answer ranks every choice.
 *
 * @example
 * ```ts
 * // Rank the policy areas by importance
 * const preferenceOrderQuestion = new PreferenceOrderQuestion({
 *   data: {
 *     id: 'q1',
 *     type: 'preferenceOrder',
 *     name: 'Rank the policy areas by their importance to you',
 *     categoryId: 'c1',
 *     choices: [
 *       { id: 'ec', label: 'Economy' },
 *       { id: 'en', label: 'Environment' },
 *       { id: 'he', label: 'Health' },
 *       { id: 'se', label: 'Security' }
 *     ]
 *   },
 *   root: new DataRoot()
 * });
 * ```
 */
export class PreferenceOrderQuestion
  extends MultipleChoiceQuestion<typeof QUESTION_TYPE.PreferenceOrder, undefined, PreferenceOrderQuestionData>
  implements DataAccessor<PreferenceOrderQuestionData>
{
  readonly objectType = OBJECT_TYPE.PreferenceOrderQuestion;

  /**
   * A ranking is always ordered, so `getChoices` keeps the rank order.
   */
  get ordered(): boolean {
    return true;
  }

  /**
   * A ranking never repeats a choice.
   */
  get allowDuplicates(): boolean {
    return false;
  }

  /**
   * A valid answer ranks every choice unless the data sets `minSelections` or `maxSelections`.
   */
  protected get defaultSelectionBounds(): { min: number; max: number } {
    return getDefaultSelectionBounds(QUESTION_TYPE.PreferenceOrder, this.choices.length);
  }

  /**
   * A set bound above the choice count is invalid.
   */
  protected get selectionBoundsRules(): SelectionBoundsRules {
    return selectionBoundsRulesFor(QUESTION_TYPE.PreferenceOrder, this.choices.length);
  }

  /**
   * Accepts an array of unique choice ids. A duplicate or malformed item, or a non-array, makes the whole value missing. Ids of choices no longer on the question are dropped, keeping the order of the rest, and an empty result is missing.
   */
  protected _ensureValue(
    value: NonNullable<unknown>
  ): AnswerValue[typeof QUESTION_TYPE.PreferenceOrder] | MissingValue {
    const strings = ensureArray(value, ensureString);
    if (isMissingValue(strings)) return MISSING_VALUE;
    const unique = ensureUnique(strings);
    if (isMissingValue(unique)) return MISSING_VALUE;
    const ids = unique.filter((id) => this.getChoice(id));
    return ids.length ? ids : MISSING_VALUE;
  }

  get isMatchable(): boolean {
    return true;
  }

  /**
   * One dimension per pair of choices, except a single one for two choices.
   */
  get normalizedDimensions(): number {
    return preferenceOrderDimensions(this.choices.length);
  }

  /**
   * Encodes the ranking as one coordinate per pair of choices with `normalizePreferenceOrder` from `@openvaa/core`.
   */
  protected _normalizeValue(
    value: AnswerValue[typeof QUESTION_TYPE.PreferenceOrder] | MissingValue
  ): CoordinateOrMissing | Array<CoordinateOrMissing> {
    return normalizePreferenceOrder({ choiceIds: this.choices.map((c) => c.id), ranking: value });
  }
}
