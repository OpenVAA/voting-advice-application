import { isBlankText } from '#lib/utils/localizedText.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { EffectiveStatus } from './listModel.ts';

/**
 * The message keys of the Admin App's question management for the values its rows carry, and the display name of a row.
 */

/** The label of each question type. */
export const QUESTION_TYPE_KEYS: Readonly<Record<AdminQuestionRow['type'], TranslationKey>> = {
  text: 'adminApp.questions.types.text',
  number: 'adminApp.questions.types.number',
  boolean: 'adminApp.questions.types.boolean',
  image: 'adminApp.questions.types.image',
  date: 'adminApp.questions.types.date',
  multipleText: 'adminApp.questions.types.multipleText',
  singleChoiceOrdinal: 'adminApp.questions.types.singleChoiceOrdinal',
  singleChoiceCategorical: 'adminApp.questions.types.singleChoiceCategorical',
  multipleChoiceCategorical: 'adminApp.questions.types.multipleChoiceCategorical',
  preferenceOrder: 'adminApp.questions.types.preferenceOrder'
};

/** The label of each category type. */
export const CATEGORY_TYPE_KEYS: Readonly<Record<AdminQuestionCategoryRow['category_type'], TranslationKey>> = {
  opinion: 'adminApp.questions.categoryTypes.opinion',
  info: 'adminApp.questions.categoryTypes.info'
};

/** The word of each effective status. */
export const STATUS_KEYS: Readonly<Record<EffectiveStatus, TranslationKey>> = {
  visible: 'adminApp.questions.status.visible',
  draft: 'adminApp.questions.status.draft',
  hiddenByCategory: 'adminApp.questions.status.hiddenByCategory'
};

/**
 * A category's or question's name as the list shows it: in the UI locale, else in the default locale, else empty, for the caller to replace with its untitled text.
 * @param name - The row's localized name.
 * @param locale - The UI locale.
 * @param defaultLocale - The project's default locale.
 * @returns The name, or `''` when neither locale has one.
 */
export function displayName(name: AdminQuestionRow['name'], locale: string, defaultLocale: string): string {
  const own = name?.[locale];
  if (!isBlankText(own)) return own as string;
  const fallback = name?.[defaultLocale];
  return isBlankText(fallback) ? '' : (fallback as string);
}
