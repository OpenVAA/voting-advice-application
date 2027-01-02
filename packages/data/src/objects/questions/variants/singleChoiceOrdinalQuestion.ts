import {
  DataProvisionError,
  isMissingValue,
  MISSING_VALUE,
  normalizeCoordinate,
  OBJECT_TYPE,
  SingleChoiceQuestion
} from '../../../internal';
import type {
  AnswerValue,
  ChoiceQuestionData,
  CoordinateOrMissing,
  DataRoot,
  MissingValue,
  QUESTION_TYPE
} from '../../../internal';

/**
 * Used for all questions which allow choosing a single enumerated answering choice and whose values can be [ordered numerically](https://en.wikipedia.org/wiki/Ordinal_data). This is the most common type of VAA questions and includes Likert questions of any scale.
 *
 * @example
 * ```ts
 * // A 5-point Likert question.
 * const likertQuestion = new SingleChoiceOrdinalQuestion(
 *   {
 *     id: 'q1',
 *     type: 'singleChoiceOrdinal',
 *     name: 'Shiba inu is the cutest dog breed in the world.',
 *     choices: [
 *       { id: '1', value: 1, label: 'Disagree strongly' },
 *       { id: '2', value: 2, label: 'Disagree somewhat' },
 *       { id: '3', value: 3, label: 'Neither agree nor disagree' },
 *       { id: '4', value: 4, label: 'Agree somewhat' },
 *       { id: '5', value: 5, label: 'Agree strongly' },
 *     ]
 *   },
 *   new DataRoot()
 * );
 * ```
 */
export class SingleChoiceOrdinalQuestion extends SingleChoiceQuestion<
  typeof QUESTION_TYPE.SingleChoiceOrdinal,
  number
> {
  readonly objectType = OBJECT_TYPE.SingleChoiceOrdinalQuestion;

  // These should not be set manually and reading them is probably not useful either
  protected min: number;
  protected max: number;

  constructor({
    data,
    root
  }: {
    data: ChoiceQuestionData<typeof QUESTION_TYPE.SingleChoiceOrdinal, number>;
    root: DataRoot;
  }) {
    super({ data, root });
    const values = this.choices.map((v) => v.normalizableValue);
    this.min = Math.min(...values);
    this.max = Math.max(...values);
    if (ordinalScaleIssues(values).some(({ code }) => code === 'zeroRange'))
      throw new DataProvisionError('The value range of the choices must be greater than 0.');
  }

  get isMatchable(): boolean {
    return true;
  }

  /**
   * Normalize the values based on the minimum and maximum values of the choices.
   */
  protected _normalizeValue(
    value: AnswerValue[typeof QUESTION_TYPE.SingleChoiceOrdinal] | MissingValue
  ): CoordinateOrMissing {
    if (isMissingValue(value)) return MISSING_VALUE;
    // We know we have the choice, because `value` is ensureed before being passed to this method.
    const numeric = this.getChoice(value)!.normalizableValue;
    return normalizeCoordinate({ value: numeric, min: this.min, max: this.max });
  }
}

/**
 * One reason the scale of an ordinal question's choice values is invalid.
 */
export interface OrdinalScaleIssue {
  code: 'zeroRange' | 'notMonotonic';
}

/**
 * The reasons the scale of an ordinal question's choice values is invalid: `zeroRange` when the lowest value equals the highest, as when every value is the same, and `notMonotonic` when they do not all rise or all fall from each choice to the next. The `SingleChoiceOrdinalQuestion` constructor throws for `zeroRange` alone, so a scale stored in another order does not stop the data from loading.
 * @param values - The `normalizableValue` of each choice, in their order.
 * @returns The issues; empty when the scale is valid.
 */
export function ordinalScaleIssues(values: ReadonlyArray<number>): Array<OrdinalScaleIssue> {
  if (Math.min(...values) === Math.max(...values)) return [{ code: 'zeroRange' }];
  const steps = new Set(values.slice(1).map((value, index) => Math.sign(value - values[index])));
  return steps.size > 1 || steps.has(0) ? [{ code: 'notMonotonic' }] : [];
}
