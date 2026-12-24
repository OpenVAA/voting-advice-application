import type { QuestionFormError } from '#lib/admin/questions/questionForm.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The text of a question form error, in the UI language.
 *
 * A `language` parameter holds a locale code and is shown as that language's name.
 * @param error - The error.
 * @param t - The translation function.
 * @param localeNames - Each project locale's language name, by code.
 * @returns The sentence shown on the field and in the error summary.
 */
export function questionFormErrorMessage(
  error: QuestionFormError,
  t: (key: TranslationKey, params?: Record<string, unknown>) => string,
  localeNames: Readonly<Record<string, string>>
): string {
  const key: TranslationKey = `adminApp.questions.editor.errors.${error.code}`;
  if (!error.params) return t(key);
  const { language, ...rest } = error.params;
  return t(key, language === undefined ? rest : { ...rest, language: localeNames[language] ?? language });
}
