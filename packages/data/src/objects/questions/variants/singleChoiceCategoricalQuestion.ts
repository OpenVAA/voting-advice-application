import { categoricalDimensions, normalizeCategorical, OBJECT_TYPE, SingleChoiceQuestion } from '../../../internal';
import type { AnswerValue, CoordinateOrMissing, MissingValue, QUESTION_TYPE } from '../../../internal';

/**
 * Used for all questions which allow choosing a single enumerated answering choice and whose values [cannot be ordered numerically](https://en.wikipedia.org/wiki/Nominal_category), i.e. the data is categorical or nominal.
 *
 * @example
 * ```ts
 * // Favourite color
 * const categoricalQuestion = new SingleChoiceCategoricalQuestion(
 *   {
 *     id: 'q1',
 *     type: 'singleChoiceCategorical',
 *     name: 'Favourite color',
 *     choices: [
 *       { id: '1', label: 'Red' },
 *       { id: '2', label: 'Green' },
 *       { id: '3', label: 'Blue' },
 *     ]
 *   },
 *   new DataRoot()
 * );
 * ```
 */
export class SingleChoiceCategoricalQuestion extends SingleChoiceQuestion<
  typeof QUESTION_TYPE.SingleChoiceCategorical,
  undefined
> {
  readonly objectType = OBJECT_TYPE.SingleChoiceCategoricalQuestion;

  get isMatchable(): boolean {
    return true;
  }

  /**
   * One dimension per choice, except a single one for two choices: `categoricalDimensions` from `@openvaa/core`.
   */
  get normalizedDimensions(): number {
    return categoricalDimensions(this.choices.length);
  }

  /**
   * Encodes the value with `normalizeCategorical` from `@openvaa/core`, which documents the model and its `[0, 2/n]` distance range.
   */
  protected _normalizeValue(
    value: AnswerValue[typeof QUESTION_TYPE.SingleChoiceCategorical] | MissingValue
  ): CoordinateOrMissing | Array<CoordinateOrMissing> {
    return normalizeCategorical({ choiceIds: this.choices.map((c) => c.id), value });
  }
}
