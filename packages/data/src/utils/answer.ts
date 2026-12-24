import { isEmptyValue } from '../internal';
import type { Answer } from '../internal';

/**
 * Checks if the answer value is empty across different data types. Note that this is different from strictly checking for `MISSING_VALUE`.
 * NB. See `isEmptyValue` for notes.
 */
export function isEmptyAnswer(answer: Answer): boolean {
  return isEmptyValue(answer.value);
}
