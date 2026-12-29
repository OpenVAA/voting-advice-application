import { z } from 'zod';
import { CHOICE_TYPES, MIN_CHOICES } from '#lib/admin/questions/questionForm.ts';
import { isBlankText } from '#lib/utils/localizedText.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';

/**
 * What a category or question lacks before it may be published.
 *
 * The rules: a name in every project locale; a short name or description that has text in any locale has it in every one; a choice question has at least two choices, each labelled in every locale, a plain-string label counting as present in all; and a category is ready only while every non-draft question in it is, since publishing it makes them public. Reasons are codes, never text: the page maps them to its messages.
 *
 * The authority is the database, whose trigger `enforce_content_rule` (`532-content-rules.sql`) refuses such a publish with the same reasons. The functions here tell the person beforehand.
 */

/** The reason codes, in the order a readiness check lists them. */
export const READINESS_REASON_CODES = [
  'nameMissing',
  'fieldMissing',
  'choicesTooFew',
  'choiceLabelsMissing',
  'questionsNotReady'
] as const;

/** A reason code. */
export type ReadinessReasonCode = (typeof READINESS_REASON_CODES)[number];

/** The reasons as the database states them when it refuses a publish. */
export const ReadinessReasonsSchema = z.array(
  z.discriminatedUnion('code', [
    z.object({ code: z.literal('nameMissing'), locales: z.array(z.string()) }),
    z.object({ code: z.literal('fieldMissing'), field: z.enum(['short_name', 'info']), locales: z.array(z.string()) }),
    z.object({ code: z.literal('choicesTooFew') }),
    z.object({ code: z.literal('choiceLabelsMissing'), locales: z.array(z.string()) }),
    z.object({ code: z.literal('questionsNotReady'), questionIds: z.array(z.string()) })
  ])
);

/** One reason an item is not ready, with the locales or questions it concerns. */
export type ReadinessReason = z.infer<typeof ReadinessReasonsSchema>[number];

/** The localized fields that are optional but, once written in one locale, required in every one. */
const OPTIONAL_FIELDS = ['short_name', 'info'] as const;

/**
 * What a question lacks before it may be published.
 *
 * The page shows these reasons beside the question's status and disables its publish action.
 * @param question - The question's localized fields, type and choices.
 * @param locales - The project's locales, default first; reasons name missing locales in this order.
 * @returns The reasons in a fixed order (name, short name, description, too few choices, choice labels), empty when the question is ready.
 */
export function questionReadiness(
  question: Pick<AdminQuestionRow, 'name' | 'short_name' | 'info' | 'type' | 'choices'>,
  locales: ReadonlyArray<string>
): Array<ReadinessReason> {
  const reasons = ownReadiness(question, locales);
  if (!CHOICE_TYPES.includes(question.type)) return reasons;
  const choices = question.choices ?? [];
  if (choices.length < MIN_CHOICES) reasons.push({ code: 'choicesTooFew' });
  const missing = locales.filter((locale) =>
    choices.some(({ label }) => typeof label !== 'string' && isBlankText(label[locale]))
  );
  if (missing.length) reasons.push({ code: 'choiceLabelsMissing', locales: missing });
  return reasons;
}

/**
 * What a category lacks before it may be published: its own name, short name and description, and every non-draft question in it that is not ready.
 *
 * The page shows these reasons under the category's meta line and disables its publish action.
 * @param category - The category's localized fields.
 * @param questions - The questions in the category; drafts are not checked, since publishing the category leaves them hidden.
 * @param locales - The project's locales, default first.
 * @returns The reasons in a fixed order, the not-ready questions last, empty when the category is ready.
 */
export function categoryReadiness(
  category: Pick<AdminQuestionCategoryRow, 'name' | 'short_name' | 'info'>,
  questions: ReadonlyArray<AdminQuestionRow>,
  locales: ReadonlyArray<string>
): Array<ReadinessReason> {
  const reasons = ownReadiness(category, locales);
  const questionIds = questions
    .filter((question) => !question.draft && questionReadiness(question, locales).length > 0)
    .map(({ id }) => id);
  if (questionIds.length) reasons.push({ code: 'questionsNotReady', questionIds });
  return reasons;
}

/**
 * The reasons that are not among those an item had before, each narrowed to its new locales. A published item may keep what it already lacks.
 * @param before - The reasons of the stored item.
 * @param after - The reasons of the item as it would be saved.
 */
export function addedReasons(
  before: ReadonlyArray<ReadinessReason>,
  after: ReadonlyArray<ReadinessReason>
): Array<ReadinessReason> {
  return after.flatMap((reason) => {
    const known = before.find(
      (other) => other.code === reason.code && !('field' in reason && 'field' in other && other.field !== reason.field)
    );
    if (!known) return [reason];
    if (!('locales' in reason) || !('locales' in known)) return [];
    const locales = reason.locales.filter((locale) => !known.locales.includes(locale));
    return locales.length ? [{ ...reason, locales }] : [];
  });
}

/** The name, short name and description reasons a category and a question share. */
function ownReadiness(
  item: Pick<AdminQuestionRow, 'name' | 'short_name' | 'info'>,
  locales: ReadonlyArray<string>
): Array<ReadinessReason> {
  const reasons: Array<ReadinessReason> = [];
  const nameMissing = locales.filter((locale) => isBlankText(item.name?.[locale]));
  if (nameMissing.length) reasons.push({ code: 'nameMissing', locales: nameMissing });
  for (const field of OPTIONAL_FIELDS) {
    const value = item[field];
    if (!value || Object.values(value).every(isBlankText)) continue;
    const missing = locales.filter((locale) => isBlankText(value[locale]));
    if (missing.length) reasons.push({ code: 'fieldMissing', field, locales: missing });
  }
  return reasons;
}
