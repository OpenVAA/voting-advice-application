import {
  LOWEST_SELECTIONS,
  numberRangeIssues,
  ordinalScaleIssues,
  selectionBoundsIssues,
  selectionBoundsRulesFor
} from '@openvaa/data';
import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { OrdinalScaleIssue } from '@openvaa/data';

/**
 * The rules that keep a question constructible for voters, read from `@openvaa/data`'s checkers: a question that breaks one makes `@openvaa/data` throw when the voter app builds it, except a number question whose lowest value is above its highest, which loads and takes no answer. The question editor and the question import both apply them, so neither can save what the other would refuse. The only rules kept here are those the data package does not state: an item count whose lowest is above its highest, and a ranking choice id that is a number.
 *
 * The rules judge values only, never their form: a setting that is not a number, or a choice value that is not a finite number, is left to the caller's own format checks, and so is each selection bound alone, whose limits {@link boundRule} gives. Rules about texts, scope and the number of choices belong to the caller.
 */

/** A question type. */
type QuestionType = AdminQuestionEditorRow['type'];

/** What makes a question unsafe for voters. */
export type QuestionSafetyCode =
  'rangeEmpty' | 'scaleFlat' | 'scaleNotMonotonic' | 'choiceValueMissing' | 'minAboveMax' | 'rankingIdsNotText';

/** The code each scale issue of `@openvaa/data` is reported by. */
const SCALE_CODES: Record<OrdinalScaleIssue['code'], 'scaleFlat' | 'scaleNotMonotonic'> = {
  zeroRange: 'scaleFlat',
  notMonotonic: 'scaleNotMonotonic'
};

/** One reason a question is unsafe, with the setting key it is shown on and the values its message needs. */
export type QuestionSafetyIssue = {
  code: QuestionSafetyCode;
  /** The lower setting key of a bound pair, for `rangeEmpty` and `minAboveMax`. */
  key?: string;
  /** `position` (1-based) for `choiceValueMissing`; `positions` (1-based) for `rankingIdsNotText`. */
  params?: Record<string, unknown>;
};

/** The question as the rules read it. */
export type QuestionSafetyInput = {
  type: QuestionType;
  choices?: ReadonlyArray<{ id: string | number; normalizableValue?: number }>;
  settings: Readonly<Record<string, unknown>>;
};

/** What one numeric setting accepts: whether it is whole, and its lowest and highest value. */
export type SettingRule = { whole: boolean; min?: number; max?: number };

/** The bound pair a type's settings form: the lower and upper key and the rule of each. */
export type BoundRule = { lower: string; upper: string; lowerRule: SettingRule; upperRule: SettingRule };

/**
 * The bound pair of a type.
 * @param type - The question type.
 * @param choiceCount - The number of choices, which bounds a ranking question's selections.
 * @returns The pair, or undefined when the type has none.
 */
export function boundRule(type: QuestionType, choiceCount: number): BoundRule | undefined {
  switch (type) {
    case 'number':
      return { lower: 'min', upper: 'max', lowerRule: { whole: false }, upperRule: { whole: false } };
    case 'multipleText':
      return {
        lower: 'minItems',
        upper: 'maxItems',
        lowerRule: { whole: true, min: 1 },
        upperRule: { whole: true, min: 1 }
      };
    case 'multipleChoiceCategorical':
    case 'preferenceOrder': {
      const { choiceCount: highest, lowestMinSelections = LOWEST_SELECTIONS } = selectionBoundsRulesFor(
        type,
        choiceCount
      );
      const ceiling = highest === undefined ? {} : { max: highest };
      return {
        lower: 'minSelections',
        upper: 'maxSelections',
        lowerRule: { whole: true, min: lowestMinSelections, ...ceiling },
        upperRule: { whole: true, min: LOWEST_SELECTIONS, ...ceiling }
      };
    }
    default:
      return undefined;
  }
}

/**
 * The reasons a question is unsafe for voters.
 *
 * - `choiceValueMissing` (`position`) for each choice of an ordinal question without a finite value, and, when every choice has one, `scaleFlat` when all are the same and `scaleNotMonotonic` when they do not all rise or all fall from each choice to the next.
 * - `rankingIdsNotText` (`positions`) when a ranking question has a choice with a numeric id.
 * - `minAboveMax` when a bound pair's lower value is above its upper one, and for a number question `rangeEmpty` when they are equal; both on the lower key. A pair is judged only when both values are finite numbers, and a selection pair only when each bound is within its limits.
 * @param question - The question's type, choices in order and settings.
 * @returns The issues; empty when the question is safe.
 */
export function questionSafetyIssues(question: QuestionSafetyInput): Array<QuestionSafetyIssue> {
  const issues: Array<QuestionSafetyIssue> = [];
  const choices = question.choices ?? [];

  if (question.type === 'singleChoiceOrdinal') {
    const values: Array<number> = [];
    choices.forEach((choice, index) => {
      if (isFiniteNumber(choice.normalizableValue)) values.push(choice.normalizableValue);
      else issues.push({ code: 'choiceValueMissing', params: { position: index + 1 } });
    });
    if (values.length >= 2 && values.length === choices.length)
      for (const { code } of ordinalScaleIssues(values)) issues.push({ code: SCALE_CODES[code] });
  }

  if (question.type === 'preferenceOrder') {
    const positions = choices.flatMap((choice, index) => (typeof choice.id === 'string' ? [] : [index + 1]));
    if (positions.length > 0) issues.push({ code: 'rankingIdsNotText', params: { positions } });
  }

  const rule = boundRule(question.type, choices.length);
  if (rule) {
    const lower = question.settings[rule.lower];
    const upper = question.settings[rule.upper];
    if (isFiniteNumber(lower) && isFiniteNumber(upper))
      issues.push(...boundIssues(question.type, rule, lower, upper, choices.length));
  }
  return issues;
}

/** The issues of a bound pair whose values are both finite numbers: a number range is judged by `numberRangeIssues`, and a selection pair by `selectionBoundsIssues`, whose single-bound issues {@link boundRule}'s limits leave to the caller. */
function boundIssues(
  type: QuestionType,
  rule: BoundRule,
  lower: number,
  upper: number,
  choiceCount: number
): Array<QuestionSafetyIssue> {
  if (type === 'multipleChoiceCategorical' || type === 'preferenceOrder') {
    const issues = selectionBoundsIssues(lower, upper, selectionBoundsRulesFor(type, choiceCount));
    return issues.some(({ code }) => code === 'minAboveMax') ? [{ code: 'minAboveMax', key: rule.lower }] : [];
  }
  if (type === 'number')
    return numberRangeIssues(lower, upper).map(({ code }) => ({
      code: code === 'zeroRange' ? 'rangeEmpty' : code,
      key: rule.lower
    }));
  return lower > upper ? [{ code: 'minAboveMax', key: rule.lower }] : [];
}

/** Whether a value is a finite number. */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
