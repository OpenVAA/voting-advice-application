import {
  DataProvisionError,
  DataTypeError,
  ensureNumber,
  isMissingValue,
  MISSING_VALUE,
  normalizeCoordinate,
  OBJECT_TYPE,
  Question
} from '../../../internal';
import type {
  AnswerValue,
  CoordinateOrMissing,
  DataAccessor,
  DataRoot,
  MissingValue,
  NumberQuestionData,
  QUESTION_TYPE
} from '../../../internal';

/**
 * A possibly matchable simple question whose answer is a number. The question is matchable if it has a defined `min` and `max` range.
 */
export class NumberQuestion
  extends Question<typeof QUESTION_TYPE.Number, NumberQuestionData>
  implements DataAccessor<NumberQuestionData>
{
  readonly objectType = OBJECT_TYPE.NumberQuestion;

  constructor({ data, root }: { data: NumberQuestionData; root: DataRoot }) {
    super({ data, root });
    if (numberRangeIssues(this.min, this.max).some(({ code }) => code === 'zeroRange'))
      throw new DataProvisionError('If defined, the min-max range must be greater than zero.');
  }

  protected _ensureValue(value: NonNullable<unknown>) {
    return ensureNumber(value);
  }

  /**
   * Optional formatting options for the `number`.
   */
  get format(): Intl.NumberFormatOptions | null {
    return this.data.format ?? null;
  }

  /**
   * Optional minimum value for the number question. If both `min` and `max` are provided, the question can be used in matching.
   */
  get min(): number | null {
    return this.data.min ?? null;
  }

  /**
   * Optional maximum value for the number question. If both `min` and `max` are provided, the question can be used in matching.
   */
  get max(): number | null {
    return this.data.max ?? null;
  }

  /**
   * The range length of possible values for the number question.
   */
  get range(): number | null {
    return this.min != null && this.max != null ? Math.abs(this.max - this.min) : null;
  }

  /**
   * The question is matchable if both `min` and `max` are provided.
   */
  get isMatchable(): boolean {
    return this.range != null;
  }

  /**
   * Normalizes the value within the min–max range. A value outside the range, such as an answer given before the range was narrowed, is missing.
   */
  protected _normalizeValue(value: AnswerValue[typeof QUESTION_TYPE.Number] | MissingValue): CoordinateOrMissing {
    const min = this.min;
    const max = this.max;
    if (min == null || max == null)
      throw new DataTypeError(
        'This Question does not support value normalization because it does not have a defined range.'
      );
    if (isMissingValue(value) || value < min || value > max) return MISSING_VALUE;
    return normalizeCoordinate({ value, min, max });
  }
}

/**
 * One reason the value range of a number question is invalid.
 */
export interface NumberRangeIssue {
  code: 'zeroRange' | 'minAboveMax';
}

/**
 * The reasons the value range of a number question is invalid: `zeroRange` when both bounds are set and equal, and `minAboveMax` when both are set and `min` is above `max`, a range that no value is within. The `NumberQuestion` constructor throws for `zeroRange` alone, so a stored reversed range does not stop the data from loading.
 * @param min - The optional minimum value.
 * @param max - The optional maximum value.
 * @returns The issues; empty when the range is valid.
 */
export function numberRangeIssues(min?: number | null, max?: number | null): Array<NumberRangeIssue> {
  if (min == null || max == null || min < max) return [];
  return [{ code: min === max ? 'zeroRange' : 'minAboveMax' }];
}
