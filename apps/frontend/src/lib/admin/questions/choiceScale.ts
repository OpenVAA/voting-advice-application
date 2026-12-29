import { newChoiceId } from '#lib/admin/questions/choiceId.ts';
import type { AdminChoice, AdminQuestionRow } from '@openvaa/app-shared';
import type { FormChoice } from '#lib/admin/questions/questionForm.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * The choices of a scale: the values their order gives, whether values set by hand can be matched with, and which questions have the same choices.
 */

/** Another question whose choices can be used in, or changed with, the one being edited. */
export type ScaleQuestion = Pick<AdminQuestionRow, 'id' | 'name' | 'updated_at'> & {
  choices: Array<AdminChoice>;
  /** The answers to it, or `null` when they were not counted. */
  answers: AnswerTotal | null;
};

/** A question whose choices are saved with the edited one's, and the version it was read with. */
export type SharedQuestion = { id: string; expectedVersion: string };

/** How far two steps may differ and still be read as even, since decimals are rounded. */
const STEP_TOLERANCE = 0.001;

/** Whether the values are those the order gives: 1, 2, 3 and so on. */
export function isAutomatic(values: ReadonlyArray<number>): boolean {
  return values.every((value, index) => value === index + 1);
}

/** Whether every value is higher than the one before it, or every one lower. A value that is not a number is neither. */
export function isMonotonic(values: ReadonlyArray<number>): boolean {
  const steps = stepsOf(values);
  return steps.every((step) => step > 0) || steps.every((step) => step < 0);
}

/** Whether the values are equally far apart. */
export function isEven(values: ReadonlyArray<number>): boolean {
  return stepsOf(values).every((step, _, all) => Math.abs(step - all[0]) < STEP_TOLERANCE);
}

/**
 * The values with one more at `at`: halfway between its neighbours, or one step past the end.
 * @param values - The values, in order.
 * @param at - The index of the new one.
 */
export function widened(values: ReadonlyArray<number>, at: number): Array<number> {
  const before = values[at - 1];
  const after = values[at];
  const value =
    before === undefined
      ? after === undefined
        ? 1
        : after - (values[1] - after || 1)
      : after === undefined
        ? before + (before - values[at - 2] || 1)
        : (before + after) / 2;
  return values.toSpliced(at, 0, Math.round(value * 10_000) / 10_000);
}

/**
 * Whether two questions have the same choices: the same texts in every language and the same values, in the same order.
 * @param a - The choices of the one.
 * @param b - The choices of the other.
 * @param defaultLocale - The language of a label stored as plain text.
 */
export function sameChoices(
  a: ReadonlyArray<AdminChoice> | null,
  b: ReadonlyArray<AdminChoice> | null,
  defaultLocale: string
): boolean {
  if (!a?.length || a.length !== b?.length) return false;
  return a.every(
    (choice, index) =>
      choice.normalizableValue === b[index].normalizableValue &&
      textKey(choice.label, defaultLocale) === textKey(b[index].label, defaultLocale)
  );
}

/**
 * An edit of a question's choices as an edit of another question's that has the same ones: each choice is matched by its stored place, and keeps the id the other question knows it by.
 * @param stored - The edited question's choices as stored.
 * @param other - The other question's choices as stored, the same by {@link sameChoices}.
 * @param edited - The edited choices.
 */
export function choicesForOther(
  stored: ReadonlyArray<AdminChoice>,
  other: ReadonlyArray<AdminChoice>,
  edited: ReadonlyArray<FormChoice>
): Array<FormChoice> {
  const taken = other.map(({ id }) => id);
  return edited.map((choice) => {
    const place = stored.findIndex(({ id }) => id === choice.id);
    if (place >= 0) return { ...choice, id: other[place].id };
    const id = newChoiceId(taken);
    taken.push(id);
    return { ...choice, id };
  });
}

function stepsOf(values: ReadonlyArray<number>): Array<number> {
  return values.slice(1).map((value, index) => value - values[index]);
}

/** A label's texts as one key, blank ones left out and languages in order. */
function textKey(label: AdminChoice['label'], defaultLocale: string): string {
  const texts = typeof label === 'string' ? { [defaultLocale]: label } : label;
  return JSON.stringify(
    Object.entries(texts)
      .map(([locale, text]) => [locale, text?.trim()])
      .filter(([, text]) => text)
      .sort(([one = ''], [other = '']) => one.localeCompare(other))
  );
}
