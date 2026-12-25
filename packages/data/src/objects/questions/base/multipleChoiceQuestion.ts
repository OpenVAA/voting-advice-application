import {
  ChoiceQuestion,
  DataProvisionError,
  ensureArray,
  ensureUnique,
  isMissingValue,
  MULTIPLE_CHOICE_QUESTION_TYPE,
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
 * The effective bounds of a question whose data sets neither `minSelections` nor `maxSelections`, the `defaults` of `getEffectiveSelectionBounds`: a categorical question takes from one choice to every choice, a ranking every choice.
 * @param type - The multiple-choice question type.
 * @param choiceCount - The number of the question's choices.
 */
export function getDefaultSelectionBounds(
  type: MultipleChoiceQuestionType,
  choiceCount: number
): { min: number; max: number } {
  return { min: type === MULTIPLE_CHOICE_QUESTION_TYPE.PreferenceOrder ? choiceCount : 1, max: choiceCount };
}

/**
 * The rules `selectionBoundsIssues` checks the bounds against, beyond those it always applies.
 */
export interface SelectionBoundsRules {
  /**
   * The prefix of the error message `assertValidSelectionBounds` throws, naming whose bounds these are. @defaultValue 'Selection bounds'
   */
  context?: string;
  /**
   * The number of the question's choices. When given, a set bound above it is invalid.
   */
  choiceCount?: number;
  /**
   * The least valid set `minSelections`. @defaultValue `LOWEST_SELECTIONS`
   */
  lowestMinSelections?: number;
}

/**
 * The least valid set `maxSelections`, and the least valid set `minSelections` unless `SelectionBoundsRules.lowestMinSelections` says otherwise.
 */
export const LOWEST_SELECTIONS = 1;

/**
 * The rules the bounds of a multiple-choice question type are checked against: a categorical question admits a set `minSelections` of 0 and clamps a bound above the choice count, a ranking refuses a bound above the choice count.
 * @param type - The multiple-choice question type.
 * @param choiceCount - The number of the question's choices.
 */
export function selectionBoundsRulesFor(type: MultipleChoiceQuestionType, choiceCount: number): SelectionBoundsRules {
  return type === MULTIPLE_CHOICE_QUESTION_TYPE.PreferenceOrder ? { choiceCount } : { lowestMinSelections: 0 };
}

/**
 * One reason the selection bounds set in the data are invalid, on the bound it concerns. `minAboveMax` is on `minSelections`.
 */
export interface SelectionBoundsIssue {
  code: 'notInteger' | 'belowLowest' | 'aboveChoiceCount' | 'minAboveMax';
  key: 'minSelections' | 'maxSelections';
}

/**
 * The reasons the bounds on the number of choices a valid answer selects, as set in the data, are invalid. An absent bound is not checked.
 * @param minSelections - The optional least number of selected choices.
 * @param maxSelections - The optional most number of selected choices.
 * @param rules - The `SelectionBoundsRules` beyond those always applied.
 * @returns For each set bound, `notInteger` if it is not an integer, else `belowLowest` if it is below its lowest (`lowestMinSelections` for `minSelections`, `LOWEST_SELECTIONS` for `maxSelections`), else `aboveChoiceCount` if `choiceCount` is given and it exceeds it; and when both bounds are set and neither has an issue, `minAboveMax` if `minSelections` exceeds `maxSelections`. Empty when the bounds are valid.
 */
export function selectionBoundsIssues(
  minSelections?: number | null,
  maxSelections?: number | null,
  { choiceCount, lowestMinSelections = LOWEST_SELECTIONS }: SelectionBoundsRules = {}
): Array<SelectionBoundsIssue> {
  const issues: Array<SelectionBoundsIssue> = [];
  for (const [key, bound, lowest] of [
    ['minSelections', minSelections, lowestMinSelections],
    ['maxSelections', maxSelections, LOWEST_SELECTIONS]
  ] as const) {
    if (bound == null) continue;
    if (!Number.isInteger(bound)) issues.push({ code: 'notInteger', key });
    else if (bound < lowest) issues.push({ code: 'belowLowest', key });
    else if (choiceCount != null && bound > choiceCount) issues.push({ code: 'aboveChoiceCount', key });
  }
  if (!issues.length && minSelections != null && maxSelections != null && minSelections > maxSelections)
    issues.push({ code: 'minAboveMax', key: 'minSelections' });
  return issues;
}

/**
 * Checks the bounds on the number of choices a valid answer selects, as set in the data.
 * @param minSelections - The optional least number of selected choices.
 * @param maxSelections - The optional most number of selected choices.
 * @param rules - The `SelectionBoundsRules` beyond those always applied.
 * @throws `DataProvisionError` on the first issue `selectionBoundsIssues` finds.
 */
export function assertValidSelectionBounds(
  minSelections?: number | null,
  maxSelections?: number | null,
  rules: SelectionBoundsRules = {}
): void {
  const [issue] = selectionBoundsIssues(minSelections, maxSelections, rules);
  if (!issue) return;
  const { context = 'Selection bounds', choiceCount, lowestMinSelections = LOWEST_SELECTIONS } = rules;
  const bound = issue.key === 'minSelections' ? minSelections : maxSelections;
  const lowest = issue.key === 'minSelections' ? lowestMinSelections : LOWEST_SELECTIONS;
  const message = {
    notInteger: `${issue.key} must be an integer of at least ${lowest}, got ${bound}.`,
    belowLowest: `${issue.key} must be an integer of at least ${lowest}, got ${bound}.`,
    aboveChoiceCount: `${issue.key} (${bound}) exceeds the number of choices (${choiceCount}).`,
    minAboveMax: `minSelections (${minSelections}) exceeds maxSelections (${maxSelections}).`
  }[issue.code];
  throw new DataProvisionError(`${context}: ${message}`);
}

/**
 * Whether a number of selected choices is within effective bounds, such as those of `getEffectiveSelectionBounds`.
 * @param count - The number of selected choices.
 * @param bounds - The effective `min` and `max`, inclusive.
 */
export function isSelectionCountWithinBounds(count: number, bounds: { min: number; max: number }): boolean {
  return count >= bounds.min && count <= bounds.max;
}
