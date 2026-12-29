import { isClearToken, isEqualJson, isPlainObject } from '@openvaa/app-shared';
import { QUESTION_TYPE } from '@openvaa/data';
import { isEmptyValue } from '#lib/admin/collections/import/importValues.ts';
import { isOutsideLimits, readAnswer } from './readAnswer';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { EntityIssue, EntityIssueCode } from './entityImportCodes';
import type { ImportQuestion } from './entityImportContext';

/**
 * The answers of one entity of an import joined with its stored ones. An answer the file does not name is left as it is.
 */

/** Answers by the questions' external ids, each with an optional comment. */
export type InterchangeAnswers = Record<string, { value: unknown; info?: unknown }>;

/**
 * The result of a merge.
 * - `answers`: every answer after the merge.
 * - `unserved`: the locales of the given text that the project does not serve, whose text is left out.
 * - `issues`: the problems, each at `[question]`.
 */
export type AnswerMerge = { answers: InterchangeAnswers; unserved: Array<string>; issues: Array<EntityIssue> };

/** What a merge of answers reads besides the answers. */
export type AnswerMergeOptions = {
  questions: Readonly<Record<string, ImportQuestion>>;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
};

/**
 * Join the given answers with the stored ones. A given value replaces the stored one. The answer to a text question, when it is text by locale on either side, and a comment join the stored one locale by locale, a plain text counting as text in the default locale. The clear token removes an answer or one locale of a comment. A joined answer that differs from the stored one is held to the question's limits, as the database holds it.
 * @param given - The answers the file gives.
 * @param stored - The stored answers.
 * @param options - See {@link AnswerMergeOptions}.
 */
export function mergeAnswers(
  given: Readonly<Record<string, unknown>>,
  stored: Readonly<InterchangeAnswers>,
  { questions, locales, defaultLocale }: AnswerMergeOptions
): AnswerMerge {
  const answers: InterchangeAnswers = { ...stored };
  const unserved = new Set<string>();
  const issues: Array<EntityIssue> = [];

  /** Text by locale joined with the given one, without what the project does not serve. */
  function joined(base: ImportItem, texts: ImportItem): ImportItem {
    const next = { ...base };
    for (const [locale, text] of Object.entries(texts)) {
      if (isClearToken(text)) delete next[locale];
      else if (isEmptyValue(text)) continue;
      else if (locales.includes(locale)) next[locale] = text;
      else unserved.add(locale);
    }
    return next;
  }

  for (const [id, entry] of Object.entries(given)) {
    const question = Object.hasOwn(questions, id) ? questions[id] : undefined;
    const refusal = refusalOf(question);
    if (refusal) {
      issues.push({ code: refusal, path: [id], params: { id } });
      continue;
    }
    const { value, info } = isPlainObject(entry) ? entry : { value: isClearToken(entry) ? entry : undefined };
    if (isClearToken(value)) {
      delete answers[id];
      continue;
    }
    const before = Object.hasOwn(stored, id) ? stored[id] : undefined;
    let after = before?.value;
    if (!isEmptyValue(value)) {
      after = readAnswer(question!, value);
      if (after === undefined) {
        issues.push({ code: 'invalid_answer', path: [id], params: { id } });
        continue;
      }
      if (question!.type === QUESTION_TYPE.Text && (isPlainObject(after) || isPlainObject(before?.value)))
        after = joined(textByLocale(before?.value, defaultLocale), textByLocale(after, defaultLocale));
      if (!isEqualJson(after, before?.value) && isOutsideLimits(question!, after)) {
        const { min, max } = question!;
        issues.push({ code: 'answer_outside_limit', path: [id], params: { id, min, max } });
        continue;
      }
    }
    const comment = isEmptyValue(info)
      ? before?.info
      : joined(textByLocale(before?.info, defaultLocale), textByLocale(info, defaultLocale));
    if (isEmptyValue(after)) {
      if (!isEmptyValue(comment)) issues.push({ code: 'comment_without_answer', path: [id], params: { id } });
      continue;
    }
    answers[id] = { value: after, ...(isEmptyValue(comment) ? {} : { info: comment }) };
  }
  return { answers, unserved: [...unserved], issues };
}

/** Why a question takes no answer from an import, or `undefined` when it does. */
function refusalOf(question: ImportQuestion | undefined): EntityIssueCode | undefined {
  if (!question) return 'unknown_question';
  if (question.type === QUESTION_TYPE.Image) return 'image_answer';
  return question.draft ? 'draft_question' : undefined;
}

/** Text by locale; a plain text is in the default locale. */
function textByLocale(value: unknown, defaultLocale: string): ImportItem {
  return isPlainObject(value) ? value : typeof value === 'string' && value !== '' ? { [defaultLocale]: value } : {};
}
