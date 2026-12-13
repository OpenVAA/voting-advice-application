import { isLocalizedString, StoredImageSchema } from '@openvaa/app-shared';
import { formatId } from '#lib/api/utils/formatId.ts';
import { translate } from '#lib/i18n/index.ts';
import type { LocalizedString, StoredImage } from '@openvaa/app-shared';
import type { Answers, Image } from '@openvaa/data';

/**
 * Answers in their stored shape, by question id: a value as stored and an optional localized info text. A `LocalizedAnswers` object satisfies it, and so do an entity's saved answers as the Contestant App holds them.
 */
export type ParsableAnswers = Readonly<
  Record<string, { readonly value?: unknown; readonly info?: LocalizedString | string | null } | null | undefined>
>;

/** How `parseAnswers` treats the values it does not translate. */
export type ParseAnswersOptions = {
  /** Turns an image value in its stored shape into an `Image`. Without it a stored image is read as any other value. */
  resolveImage?: (stored: StoredImage) => Image;
};

/**
 * Whether `value` is a collection of localized strings — the shape a multilingual `multipleText` answer is stored in, one localized string per row.
 *
 * This is the single seam where a stored answer value is resolved to the reading locale, so a shape it does not recognize is passed through untranslated and then dropped downstream by the question's own value check. Without this arm a multilingual row list would save correctly and read back empty, losing the candidate's answer with no error anywhere. A `multipleChoice` answer is an array of plain id strings and is NOT matched, because a plain string is not a localized one.
 */
function isLocalizedStringArray(value: unknown): value is Array<LocalizedString> {
  return Array.isArray(value) && value.length > 0 && value.every((v) => isLocalizedString(v));
}

/**
 * A value that is an image in its stored shape, resolved with `resolveImage`, or `undefined` for any other value or without `resolveImage`. Tested before the localized-string arm, which would otherwise read a stored image's path as a text.
 */
function resolveStoredImage(value: unknown, resolveImage: ParseAnswersOptions['resolveImage']): Image | undefined {
  if (!resolveImage) return undefined;
  const stored = StoredImageSchema.safeParse(value);
  return stored.success ? resolveImage(stored.data) : undefined;
}

/**
 * Turn answers in their stored shape into the data model's `Answers`: with `resolveImage` a stored image becomes an `Image`, a localized text is read in the locale, with the locale fallback of `translate`, a list of them likewise, and a date becomes its ISO string.
 * @param answers - The answers as stored.
 * @param locale - The locale to read localized texts in, or `null` for the current one.
 * @param options - See {@link ParseAnswersOptions}.
 * @returns An `Answers` object, or `undefined` when there are no answers.
 */
export function parseAnswers(
  answers: ParsableAnswers | null | undefined,
  locale: string | null,
  { resolveImage }: ParseAnswersOptions = {}
): Answers | undefined {
  if (!answers) return undefined;
  const dict = {} as Answers;
  Object.entries(answers).forEach(([questionId, answer]) => {
    if (!answer) return;
    const { info, value } = answer;
    const qid = formatId(questionId);
    const translated =
      resolveStoredImage(value, resolveImage) ??
      (isLocalizedString(value)
        ? translate(value, locale)
        : isLocalizedStringArray(value)
          ? value.map((v) => translate(v, locale))
          : value);
    dict[qid] = {
      value: translated instanceof Date ? translated.toISOString() : translated,
      info: translate(info, locale)
    };
  });
  return dict;
}
