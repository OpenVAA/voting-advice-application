import {
  ChoiceQuestion,
  DataProvisionError,
  ensureArray,
  ensureUnique,
  isMissingValue,
  removeDuplicates
} from '../../../internal';
import type {
  Answer,
  Choice,
  DataAccessor,
  DataRoot,
  Id,
  MultipleChoiceQuestionData,
  MultipleChoiceQuestionType
} from '../../../internal';

/**
 * An abstract base class for all questions which allow choosing multiple enumerated answering choices.
 * NB. If the value array passed to `MultipleChoiceQuestion.normalizeValue` contains any missing values, the whole array is treated as missing.
 * A valid answer selects from `effectiveMinSelections` to `effectiveMaxSelections` choices. Each subclass supplies the bounds that apply when the data sets neither through `defaultSelectionBounds`, and the rules its bounds are checked against at construction through `selectionBoundsRules`.
 */
export abstract class MultipleChoiceQuestion<
  // We need to unelegantly provide `TType` and `TValue` twice because inferring then from `TData` leads to typing issues
  TType extends MultipleChoiceQuestionType,
  TValue,
  TData extends MultipleChoiceQuestionData<TType, TValue> = MultipleChoiceQuestionData<TType, TValue>
>
  extends ChoiceQuestion<TType, TValue, TData>
  implements DataAccessor<MultipleChoiceQuestionData<TType, TValue>>
{
  /**
   * @throws `DataProvisionError` if the bounds in the data fail `assertValidSelectionBounds` under the subclass's `selectionBoundsRules`.
   */
  constructor({ data, root }: { data: TData; root: DataRoot }) {
    super({ data, root });
    assertValidSelectionBounds(data.minSelections, data.maxSelections, {
      ...this.selectionBoundsRules,
      context: `Question ${data.id}`
    });
  }

  /**
   * Whether or not the same choice can be selected multiple times. @defaultValue false NB. `allowDuplicates` is assumed `false` if `ordered` is `true`.
   */
  get allowDuplicates(): boolean {
    return !this.data.ordered && (this.data.allowDuplicates ?? false);
  }

  /**
   * Whether or not the answer options can be ordered. @defaultValue false
   */
  get ordered(): boolean {
    return this.data.ordered ?? false;
  }

  /**
   * The least number of choices a valid answer selects, as set in the data.
   */
  get minSelections(): number | null {
    return this.data.minSelections ?? null;
  }

  /**
   * The most number of choices a valid answer selects, as set in the data.
   */
  get maxSelections(): number | null {
    return this.data.maxSelections ?? null;
  }

  /**
   * The least number of choices a valid answer selects, after the defaults and clamping of `getEffectiveSelectionBounds`.
   */
  get effectiveMinSelections(): number {
    return this.effectiveSelectionBounds.min;
  }

  /**
   * The most number of choices a valid answer selects, after the defaults and clamping of `getEffectiveSelectionBounds`.
   */
  get effectiveMaxSelections(): number {
    return this.effectiveSelectionBounds.max;
  }

  /**
   * The effective bounds on the number of selected choices, from `getEffectiveSelectionBounds` with the subclass's `defaultSelectionBounds`.
   */
  protected get effectiveSelectionBounds(): { min: number; max: number } {
    return getEffectiveSelectionBounds(
      this.choices.length,
      this.minSelections,
      this.maxSelections,
      this.defaultSelectionBounds
    );
  }

  /**
   * The effective bounds when the data sets neither `minSelections` nor `maxSelections`.
   */
  protected abstract get defaultSelectionBounds(): { min: number; max: number };

  /**
   * The rules beyond those of `assertValidSelectionBounds` that the bounds set in the data are checked against at construction. @defaultValue none
   */
  protected get selectionBoundsRules(): SelectionBoundsRules {
    return {};
  }

  /**
   * Whether the answer is valid and the number of choices it selects is within `effectiveMinSelections` and `effectiveMaxSelections`. This is the only place the bounds are checked: matching uses any valid value.
   * @param answer - The `Answer` to check.
   * @returns `true` when the answer answers the question.
   */
  isAnswered(answer?: Answer<unknown> | null): boolean {
    const ensured = this.ensureAnswer(answer);
    if (!ensured || isMissingValue(ensured.value)) return false;
    return isSelectionCountWithinBounds(ensured.value.length, this.effectiveSelectionBounds);
  }

  /**
   * Get the `Choice` objects corresponding to their `Id`s. If the question is `ordered`, the choices are returned in the same order as the ids, otherwise they follow the order in which they are in the question’s data.
   * NB. If `allowDuplicates` is `false`, duplicate `Choice`s will be removed.
   * @param ids - The `Id`s of the choices to retrieve.
   */
  getChoices(ids: Array<Id>): Array<Choice<TValue>> {
    let choices = ids.map((id) => this.getChoice(id)).filter((c) => c != null);
    if (!this.allowDuplicates) choices = removeDuplicates(choices);
    // If not ordered, sort the choices according to the order of the choices in the question data
    if (!this.ordered) choices.sort((a, b) => this.getChoiceIndex(a.id)! - this.getChoiceIndex(b.id)!);
    return choices;
  }

  protected _ensureValue(value: NonNullable<unknown>) {
    const array = ensureArray(value, (v) => this._ensureChoice(v));
    if (isMissingValue(array) || this.allowDuplicates) return array;
    return ensureUnique(array);
  }
}

/**
 * The one rule for the effective bounds on the number of choices a valid answer selects. When neither bound is set, the bounds are `defaults`; otherwise a missing `minSelections` is 1, a missing `maxSelections` is the choice count, and both are clamped to the choice count. Applying the rule to bounds it returned returns them unchanged.
 * @param choiceCount - The number of the question's choices.
 * @param minSelections - The optional least number of selected choices.
 * @param maxSelections - The optional most number of selected choices.
 * @param defaults - The effective bounds when neither bound is set. @defaultValue every choice, as for a ranking
 * @returns The effective `min` and `max`.
 * @throws `DataProvisionError` if the bounds fail `assertValidSelectionBounds`.
 */
export function getEffectiveSelectionBounds(
  choiceCount: number,
  minSelections?: number | null,
  maxSelections?: number | null,
  defaults: { min: number; max: number } = { min: choiceCount, max: choiceCount }
): { min: number; max: number } {
  assertValidSelectionBounds(minSelections, maxSelections);
  if (minSelections == null && maxSelections == null) return defaults;
  return {
    min: Math.min(minSelections ?? 1, choiceCount),
    max: Math.min(maxSelections ?? choiceCount, choiceCount)
  };
}

/**
 * The rules `assertValidSelectionBounds` checks the bounds against, beyond those it always applies.
 */
export interface SelectionBoundsRules {
  /**
   * The prefix of the error message, naming whose bounds these are. @defaultValue 'Selection bounds'
   */
  context?: string;
  /**
   * The number of the question's choices. When given, a set bound above it is invalid.
   */
  choiceCount?: number;
  /**
   * The least valid set `minSelections`. @defaultValue 1
   */
  lowestMinSelections?: number;
}

/**
 * Checks the bounds on the number of choices a valid answer selects, as set in the data.
 * @param minSelections - The optional least number of selected choices.
 * @param maxSelections - The optional most number of selected choices.
 * @param rules - The `SelectionBoundsRules` beyond those always applied.
 * @throws `DataProvisionError` if a set bound is not an integer, if `minSelections` is below `lowestMinSelections` or `maxSelections` below 1, if `minSelections` exceeds `maxSelections`, or if `choiceCount` is given and a set bound exceeds it.
 */
export function assertValidSelectionBounds(
  minSelections?: number | null,
  maxSelections?: number | null,
  { context = 'Selection bounds', choiceCount, lowestMinSelections = 1 }: SelectionBoundsRules = {}
): void {
  for (const [name, bound, lowest] of [
    ['minSelections', minSelections, lowestMinSelections],
    ['maxSelections', maxSelections, 1]
  ] as const) {
    if (bound == null) continue;
    if (!Number.isInteger(bound) || bound < lowest)
      throw new DataProvisionError(`${context}: ${name} must be an integer of at least ${lowest}, got ${bound}.`);
    if (choiceCount != null && bound > choiceCount)
      throw new DataProvisionError(`${context}: ${name} (${bound}) exceeds the number of choices (${choiceCount}).`);
  }
  if (minSelections != null && maxSelections != null && minSelections > maxSelections)
    throw new DataProvisionError(
      `${context}: minSelections (${minSelections}) exceeds maxSelections (${maxSelections}).`
    );
}

/**
 * Whether a number of selected choices is within effective bounds, such as those of `getEffectiveSelectionBounds`.
 * @param count - The number of selected choices.
 * @param bounds - The effective `min` and `max`, inclusive.
 */
export function isSelectionCountWithinBounds(count: number, bounds: { min: number; max: number }): boolean {
  return count >= bounds.min && count <= bounds.max;
}
