import { decodeTextList, isPlainObject } from '@openvaa/app-shared';
import { getDefaultSelectionBounds, getEffectiveSelectionBounds, QUESTION_TYPE } from '@openvaa/data';
import type { ImportQuestion } from './entityImportContext';

/**
 * The value an import gives as the answer to a question. A table cell holds text, so a text is read as the type the question asks for: a number, `TRUE` or `FALSE`, or a list of choices, as JSON or separated by commas; a value of that type is taken as it is. The count of choices is held to the question's limits here, and the other limits by {@link isOutsideLimits}.
 * @param question - The question.
 * @param value - The value the file gave.
 * @returns The answer, or `undefined` for a value the question does not take. An image is never taken.
 */
export function readAnswer({ type, choices, min, max }: ImportQuestion, value: unknown): unknown {
  switch (type) {
    case QUESTION_TYPE.Text:
      return isText(value) ? textOrTranslations(value) : undefined;
    case QUESTION_TYPE.Number: {
      const number = typeof value === 'string' && value.trim() !== '' ? Number(value.trim()) : value;
      return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
    }
    case QUESTION_TYPE.Boolean:
      return typeof value === 'string'
        ? BOOLEANS[value.trim().toLowerCase()]
        : typeof value === 'boolean'
          ? value
          : undefined;
    case QUESTION_TYPE.Date:
      return typeof value === 'string' && DATE.test(value.trim()) && !Number.isNaN(Date.parse(value.trim()))
        ? value.trim()
        : undefined;
    case QUESTION_TYPE.SingleChoiceOrdinal:
    case QUESTION_TYPE.SingleChoiceCategorical: {
      const id = choiceId(value);
      return id !== undefined && choices.includes(id) ? id : undefined;
    }
    case QUESTION_TYPE.MultipleChoiceCategorical:
    case QUESTION_TYPE.PreferenceOrder: {
      const ids = (typeof value === 'string' ? decodeTextList(value) : listOf(value))?.map(choiceId);
      if (!ids || !ids.every((id) => id !== undefined && choices.includes(id)) || new Set(ids).size !== ids.length)
        return undefined;
      const bounds = getEffectiveSelectionBounds(
        choices.length,
        min,
        max,
        getDefaultSelectionBounds(type, choices.length)
      );
      return ids.length >= bounds.min && ids.length <= bounds.max ? ids : undefined;
    }
    case QUESTION_TYPE.MultipleText: {
      const texts = listOf(value);
      return texts?.every(isText) ? texts : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Whether an answer is outside its question's limits as the database judges a new answer: a number out of its range, a text with too many characters in any language, or a list with too many texts. The limits on a choice are not judged here: {@link readAnswer} holds the answer to them.
 * @param question - The question.
 * @param value - The answer, as {@link readAnswer} gives it.
 */
export function isOutsideLimits({ type, min = -Infinity, max = Infinity }: ImportQuestion, value: unknown): boolean {
  switch (type) {
    case QUESTION_TYPE.Text:
      return textsOf(value).some((text) => [...text].length > max);
    case QUESTION_TYPE.Number:
      return (value as number) < min || (value as number) > max;
    case QUESTION_TYPE.MultipleText:
      return (value as Array<unknown>).length > max;
    default:
      return false;
  }
}

const BOOLEANS: Readonly<Record<string, boolean | undefined>> = { true: true, false: false };
const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Whether a value is a text or a text by locale. */
function isText(value: unknown): boolean {
  return (
    typeof value === 'string' ||
    (isPlainObject(value) &&
      Object.keys(value).length > 0 &&
      Object.entries(value).every(([key, text]) => LOCALE.test(key) && typeof text === 'string'))
  );
}

const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/;

/** A text, read as text by locale when it is the JSON of one. */
function textOrTranslations(value: unknown): unknown {
  if (typeof value !== 'string' || !value.trimStart().startsWith('{')) return value;
  const parsed = jsonOf(value);
  return isPlainObject(parsed) && isText(parsed) ? parsed : value;
}

/** The texts of a text or of a text by locale. */
function textsOf(value: unknown): Array<string> {
  return typeof value === 'string' ? [value] : (Object.values(value as object) as Array<string>);
}

function choiceId(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : undefined;
}

function listOf(value: unknown): Array<unknown> | undefined {
  const list = typeof value === 'string' ? jsonOf(value) : value;
  return Array.isArray(list) ? list : undefined;
}

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
