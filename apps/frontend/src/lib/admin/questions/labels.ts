import { translate } from '#lib/i18n/index.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { IconName } from '#lib/components/icon/index.ts';
import type { t as TranslateMessage } from '#lib/i18n/wrapper.ts';
import type { TranslationKey } from '#types/index.ts';
import type { EffectiveStatus } from './listModel.ts';

/**
 * The message keys of the Admin App's question management for the values its rows carry, and the title of a row.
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

/** The icon of each effective status. */
export const STATUS_ICONS: Readonly<Record<EffectiveStatus, IconName>> = {
  visible: 'show',
  draft: 'create',
  hiddenByCategory: 'hide'
};

/**
 * A category's title: its name in the locale, resolved by {@link translate}, else the untitled text.
 * @param category - The category.
 * @param locale - The locale.
 * @param t - The message function.
 * @returns The title.
 */
export function categoryTitle(
  category: Pick<AdminQuestionCategoryRow, 'name'>,
  locale: string,
  t: TranslateFn
): string {
  return translate(category.name, locale).trim() || t('adminApp.questions.category.untitled');
}

/**
 * A question's title: its name in the locale, resolved by {@link translate}, else the untitled text.
 * @param question - The question.
 * @param locale - The locale.
 * @param t - The message function.
 * @returns The title.
 */
export function questionTitle(question: Pick<AdminQuestionRow, 'name'>, locale: string, t: TranslateFn): string {
  return translate(question.name, locale).trim() || t('adminApp.questions.question.untitled');
}

/** The message function, the context's `t`. */
type TranslateFn = typeof TranslateMessage;
