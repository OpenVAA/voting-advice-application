import {
  DataProvisionError,
  ensureArray,
  ensureString,
  ensureUnique,
  isMissingValue,
  MISSING_VALUE,
  MultipleChoiceQuestion,
  normalizePreferenceOrder,
  OBJECT_TYPE,
  preferenceOrderDimensions
} from '../../../internal';
import type {
  Answer,
  AnswerValue,
  CoordinateOrMissing,
  DataAccessor,
  DataRoot,
  Id,
  MissingValue,
  PreferenceOrderQuestionData,
  QUESTION_TYPE
} from '../../../internal';

/**
 * Checks the bounds on the number of choices a valid ranking ranks, as set in the data.
 * @param min - The optional least number of ranked choices.
 * @param max - The optional most number of ranked choices.
 * @param context - The prefix of the error message, naming whose bounds these are.
 * @throws `DataProvisionError` if a set `min` or `max` is not an integer of at least 1, or if `min` exceeds `max`. Bounds above the choice count are valid.
 */
export function assertValidRankingBounds(min?: number | null, max?: number | null, context = 'Ranking bounds'): void {
  for (const [name, bound] of [
    ['min', min],
    ['max', max]
  ] as const) {
    if (bound != null && (!Number.isInteger(bound) || bound < 1))
      throw new DataProvisionError(
        `${context}: the ${name} number of ranked choices must be an integer of at least 1, got ${bound}.`
      );
  }
  if (min != null && max != null && min > max)
    throw new DataProvisionError(`${context}: the min number of ranked choices (${min}) exceeds the max (${max}).`);
}

/**
 * The one rule for the effective bounds on the number of choices a valid ranking ranks. Neither bound set means every choice must be ranked; otherwise a missing `min` is 1, a missing `max` is the choice count, and both are clamped to the choice count.
 * @param choiceCount - The number of the question's choices.
 * @param min - The optional least number of ranked choices.
 * @param max - The optional most number of ranked choices.
 * @returns The effective `min` and `max`.
 * @throws `DataProvisionError` if the bounds fail `assertValidRankingBounds`.
 */
export function getEffectiveRankingBounds(
  choiceCount: number,
  min?: number | null,
  max?: number | null
): { min: number; max: number } {
  assertValidRankingBounds(min, max);
  if (min == null && max == null) return { min: choiceCount, max: choiceCount };
  return {
    min: Math.min(min ?? 1, choiceCount),
    max: Math.min(max ?? choiceCount, choiceCount)
  };
}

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
   * @throws `DataProvisionError` if the bounds fail `assertValidRankingBounds`. Bounds above the choice count are clamped and do not throw.
   */
  constructor({ data, root }: { data: PreferenceOrderQuestionData; root: DataRoot }) {
    super({ data, root });
    assertValidRankingBounds(data.min, data.max, `Question ${data.id}`);
  }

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

  /**
   * The least number of choices a valid answer ranks, after the defaults and clamping of `getEffectiveRankingBounds`.
   */
  get effectiveMin(): number {
    return getEffectiveRankingBounds(this.choices.length, this.min, this.max).min;
  }

  /**
   * The most number of choices a valid answer ranks, after the defaults and clamping of `getEffectiveRankingBounds`.
   */
  get effectiveMax(): number {
    return getEffectiveRankingBounds(this.choices.length, this.min, this.max).max;
  }

  /**
   * Whether a valid answer must rank every choice.
   */
  get requiresCompleteRanking(): boolean {
    return this.effectiveMin === this.choices.length;
  }

  /**
   * Whether the answer is a valid ranking whose number of ranked choices is within `effectiveMin` and `effectiveMax`. This is the only place the bounds are checked: matching uses any valid ranking.
   * @param answer - The `Answer` to check.
   * @returns `true` when the answer answers the question.
   */
  isAnswered(answer?: Answer<unknown> | null): boolean {
    const ensured = this.ensureAnswer(answer);
    if (!ensured || isMissingValue(ensured.value)) return false;
    const count = ensured.value.length;
    return count >= this.effectiveMin && count <= this.effectiveMax;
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
    const ids = new Array<Id>();
    for (const item of unique) {
      const choice = this.getChoice(item);
      if (choice) ids.push(choice.id);
    }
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
