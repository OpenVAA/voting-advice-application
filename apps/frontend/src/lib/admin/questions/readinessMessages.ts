import { staticSettings } from '@openvaa/app-shared';
import { localeNames } from '#lib/admin/utils/localeNames.ts';
import { getDefaultLocale } from '#lib/i18n/index.ts';
import type { TranslationKey } from '#types/index.ts';
import type { ReadinessReason } from './readiness.ts';

/**
 * The readiness sentence of the Admin App's question management: what a category or question lacks before it may be published, in the UI locale.
 *
 * Each reason becomes its `readiness.*` phrase, the phrases are joined by the locale's own conjunction, and languages are named in the UI locale.
 */

/** What the sentence is written with. */
export interface ReadinessMessageOptions {
  /** The translation function. */
  t: (key: TranslationKey, params?: Record<string, unknown>) => string;
  /** The UI locale, whose conjunction joins the lists. */
  locale: string;
  /** The name of each project locale by its code; a locale with no name is named by its code. */
  localeNames: Readonly<Record<string, string>>;
  /** The display name of a question by its id, for a category whose questions are not ready. */
  questionName: (id: string) => string;
}

/** Locales whose nouns keep their capital inside a sentence, so a field label is not lower-cased in them. */
const NOUN_CAPITALISING_LOCALES = new Set(['de', 'lb']);

/** The form label of each optional localized field a reason can name. */
const FIELD_KEYS: Readonly<Record<'short_name' | 'info', TranslationKey>> = {
  short_name: 'adminApp.questions.fields.shortName',
  info: 'adminApp.questions.fields.info'
};

/**
 * The project's locales, the default first, which readiness requires every name to be written in.
 * @returns The locale codes of `staticSettings.supportedLocales`, the project's default locale (`getDefaultLocale()`) first.
 */
export function projectLocales(): Array<string> {
  const codes = staticSettings.supportedLocales.map(({ code }) => code);
  const defaultCode = getDefaultLocale();
  return codes.includes(defaultCode) ? [defaultCode, ...codes.filter((code) => code !== defaultCode)] : codes;
}

/**
 * The name of each project locale in the UI locale, such as `Finnish` for `fi` in `en` and `suomi` in `fi`.
 * @param uiLocale - The locale the names are written in.
 * @returns The names by locale code, the default first, as `localeNames` gives them.
 */
export function projectLocaleNames(uiLocale: string): Record<string, string> {
  return localeNames(projectLocales(), uiLocale);
}

/**
 * The reasons an item is not ready as one list, without the sentence around them, such as for a refusal that names the item itself.
 * @param reasons - The reasons, as `questionReadiness` or `categoryReadiness` give them.
 * @param options - The translation function, the UI locale, the locale names and the question names.
 * @returns The reasons' phrases joined by the UI locale's conjunction.
 */
export function readinessReasonList(reasons: ReadonlyArray<ReadinessReason>, options: ReadinessMessageOptions): string {
  return join(
    reasons.map((reason) => reasonPhrase(reason, options)),
    options.locale
  );
}

/**
 * The readiness sentence: "Not ready to publish: …" with every reason.
 * @param reasons - The reasons, as `questionReadiness` or `categoryReadiness` give them.
 * @param options - The translation function, the UI locale, the locale names and the question names.
 * @returns The sentence.
 */
export function readinessMessage(reasons: ReadonlyArray<ReadinessReason>, options: ReadinessMessageOptions): string {
  return options.t('adminApp.questions.readiness.notReady', { reasons: readinessReasonList(reasons, options) });
}

/** One reason's phrase. */
function reasonPhrase(reason: ReadinessReason, options: ReadinessMessageOptions): string {
  const { t } = options;
  switch (reason.code) {
    case 'nameMissing':
      return t('adminApp.questions.readiness.nameMissing', { languages: languages(reason.locales, options) });
    case 'fieldMissing':
      return t('adminApp.questions.readiness.fieldMissing', {
        field: inSentence(t(FIELD_KEYS[reason.field]), options.locale),
        languages: languages(reason.locales, options)
      });
    case 'choicesTooFew':
      return t('adminApp.questions.readiness.choicesTooFew');
    case 'choiceLabelsMissing':
      return t('adminApp.questions.readiness.choiceLabelsMissing', { languages: languages(reason.locales, options) });
    case 'questionsNotReady':
      return t('adminApp.questions.readiness.questionsNotReady', {
        questions: join(reason.questionIds.map(options.questionName), options.locale)
      });
  }
}

/** The locales named and joined. */
function languages(locales: ReadonlyArray<string>, { localeNames, locale }: ReadinessMessageOptions): string {
  return join(
    locales.map((code) => localeNames[code] || code),
    locale
  );
}

/**
 * A label as it reads inside a sentence: its first letter lower-cased, except in a locale that capitalises nouns.
 * @param label - The label as it stands alone.
 * @param locale - The UI locale.
 * @returns The label inside a sentence.
 */
export function inSentence(label: string, locale: string): string {
  if (NOUN_CAPITALISING_LOCALES.has(locale.split('-')[0])) return label;
  return label.charAt(0).toLocaleLowerCase(locale) + label.slice(1);
}

/** Items joined by the locale's conjunction. */
function join(items: ReadonlyArray<string>, locale: string): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
}
