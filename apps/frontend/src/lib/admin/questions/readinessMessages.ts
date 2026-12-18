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
 * The readiness sentence: "Not ready to publish: …" with every reason.
 * @param reasons - The reasons, as `questionReadiness` or `categoryReadiness` give them.
 * @param options - The translation function, the UI locale, the locale names and the question names.
 * @returns The sentence.
 */
export function readinessMessage(reasons: ReadonlyArray<ReadinessReason>, options: ReadinessMessageOptions): string {
  return options.t('adminApp.questions.readiness.notReady', { reasons: readinessReasonList(reasons, options) });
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

/** Locales whose nouns keep their capital inside a sentence, so a label is not lower-cased in them. */
const NOUN_CAPITALISING_LOCALES = new Set(['de', 'lb']);
