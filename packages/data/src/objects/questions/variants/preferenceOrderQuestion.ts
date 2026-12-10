import {
  MultipleChoiceQuestion,
  normalizePreferenceOrder,
  OBJECT_TYPE,
  preferenceOrderDimensions
} from '../../../internal';
import type {
  AnswerValue,
  CoordinateOrMissing,
  DataAccessor,
  MissingValue,
  PreferenceOrderQuestionData,
  QUESTION_TYPE
} from '../../../internal';

/**
 * A matchable question whose answer ranks the question's choices in order of preference, best first. The answer is an array of choice ids and may rank only some of the choices.
 * NB. Matching compares the relative order of every pair of choices, with unranked choices tied below every ranked one.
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
   * A ranking is always ordered, so `getChoices` keeps the rank order and a choice is never repeated.
   */
  get ordered(): boolean {
    return true;
  }

  /**
   * The least number of choices a valid answer ranks, as set in the data.
   */
  get min(): number | null {
    return this.data.min ?? null;
  }

  /**
   * The most number of choices a valid answer ranks, as set in the data.
   */
  get max(): number | null {
    return this.data.max ?? null;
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
