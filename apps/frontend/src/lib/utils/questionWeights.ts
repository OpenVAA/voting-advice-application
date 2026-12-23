import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { I18nContext } from '#lib/contexts/i18n/index.ts';

/**
 * Format a question weight for display: the locale's number format with at most three significant figures, e.g. `0,5` in Finnish and `0.333` for one third in English.
 * @param weight - The weight
 * @param locale - The locale to format for
 * @returns The formatted weight
 */
export function formatQuestionWeight(weight: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 }).format(weight);
}

/**
 * The label of a weight option: its configured `label` in the current locale, or, when it has none or that is empty, the default label, the formatted weight followed by `×`.
 * @param option - The weight option
 * @param ctx - The i18n context
 * @returns The label
 */
export function questionWeightLabel(
  option: QuestionWeightOption,
  ctx: Pick<I18nContext, 'locale' | 't' | 'translate'>
): string {
  const configured = option.label ? ctx.translate(option.label) : '';
  return configured || ctx.t('questions.weights.label', { weight: formatQuestionWeight(option.weight, ctx.locale) });
}

/**
 * The explanation of a weight, naming the formatted numeric weight. It is the weight option's tooltip and accessible description.
 * @param weight - The weight
 * @param ctx - The i18n context
 * @returns The explanation
 */
export function questionWeightDescription(weight: number, ctx: Pick<I18nContext, 'locale' | 't'>): string {
  return ctx.t('questions.weights.description', { weight: formatQuestionWeight(weight, ctx.locale) });
}
