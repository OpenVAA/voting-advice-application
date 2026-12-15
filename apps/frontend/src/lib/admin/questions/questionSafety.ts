import type { AdminQuestionEditorRow } from '@openvaa/app-shared';

/**
 * The rules that keep a question constructible for voters: a question that breaks one makes `@openvaa/data` throw when the voter app builds it. The question editor and the question import both apply them, so neither can save what the other would refuse.
 *
 * The rules judge values only, never their form: a setting that is not a number, or a choice value that is not a finite number, is left to the caller's own format checks. Rules about texts, scope and the number of choices belong to the caller.
 */

/** A question type. */
type QuestionType = AdminQuestionEditorRow['type'];

/** What makes a question unsafe for voters. */
export type QuestionSafetyCode =
  'rangeEmpty' | 'scaleFlat' | 'choiceValueMissing' | 'minAboveMax' | 'rankingIdsNotText';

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
      return {
        lower: 'minSelections',
        upper: 'maxSelections',
        lowerRule: { whole: true, min: 0 },
        upperRule: { whole: true, min: 1 }
      };
    case 'preferenceOrder':
      return {
        lower: 'minSelections',
        upper: 'maxSelections',
        lowerRule: { whole: true, min: 1, max: choiceCount },
        upperRule: { whole: true, min: 1, max: choiceCount }
      };
    default:
      return undefined;
  }
}

/**
 * The reasons a question is unsafe for voters.
 *
 * - `choiceValueMissing` (`position`) for each choice of an ordinal question without a finite value, and `scaleFlat` when every choice has one and all are the same.
 * - `rankingIdsNotText` (`positions`) when a ranking question has a choice with a numeric id.
 * - `minAboveMax` when a bound pair's lower value is above its upper one, and for a number question `rangeEmpty` when they are equal; both on the lower key. A pair is judged only when both values are finite numbers.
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
    if (values.length >= 2 && values.length === choices.length && values.every((value) => value === values[0]))
      issues.push({ code: 'scaleFlat' });
  }

  if (question.type === 'preferenceOrder') {
    const positions = choices.flatMap((choice, index) => (typeof choice.id === 'string' ? [] : [index + 1]));
    if (positions.length > 0) issues.push({ code: 'rankingIdsNotText', params: { positions } });
  }

  const rule = boundRule(question.type, choices.length);
  if (rule) {
    const lower = question.settings[rule.lower];
    const upper = question.settings[rule.upper];
    if (isFiniteNumber(lower) && isFiniteNumber(upper)) {
      if (lower > upper) issues.push({ code: 'minAboveMax', key: rule.lower });
      else if (lower === upper && question.type === 'number') issues.push({ code: 'rangeEmpty', key: rule.lower });
    }
  }
  return issues;
}

/** Whether a value is a finite number. */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
