import { localeNames } from '#lib/admin/utils/localeNames.ts';
import { getDefaultLocale, getProjectLocales } from '#lib/i18n/index.ts';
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

/**
 * The locales the project offers, the project's default first and the others in pool order: the locales readiness requires every name to be written in and the question and category forms show.
 * Read per call, so on a server it answers the requesting project's list.
 * @returns The offered locale codes, the project's default first.
 */
export function projectLocales(): Array<string> {
  const defaultLocale = getDefaultLocale();
  return [defaultLocale, ...getProjectLocales().filter((locale) => locale !== defaultLocale)];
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

/** One reason's phrase. */
function reasonPhrase(reason: ReadinessReason, options: ReadinessMessageOptions): string {
  const { t } = options;
  switch (reason.code) {
    case 'nameMissing':
      return t('adminApp.questions.readiness.nameMissing', { languages: languages(reason.locales, options) });
    case 'fieldMissing':
      return t(FIELD_MISSING_KEYS[reason.field], { languages: languages(reason.locales, options) });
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

/** The phrase of each optional localized field a reason can name. */
const FIELD_MISSING_KEYS: Readonly<Record<'short_name' | 'info', TranslationKey>> = {
  short_name: 'adminApp.questions.readiness.shortNameMissing',
  info: 'adminApp.questions.readiness.infoMissing'
};

/** The locales named and joined. */
function languages(locales: ReadonlyArray<string>, { localeNames, locale }: ReadinessMessageOptions): string {
  return join(
    locales.map((code) => localeNames[code] || code),
    locale
  );
}

/** Items joined by the locale's conjunction. */
function join(items: ReadonlyArray<string>, locale: string): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
}
