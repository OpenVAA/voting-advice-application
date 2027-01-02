/**
 * Short ids for addresses: a row's number within its project, written in 29 characters that cannot be mistaken for each other, with a check character at the end. They grow with the project: three characters for the first 840 rows, four up to 24 388, five up to 707 280.
 *
 * The check character catches every single mistyped character and every swap of two neighbours, so a typo names nothing instead of another row.
 *
 * The database makes them, in `private.short_id_encode`; this module reads them as a person types them.
 */

/** No vowels, so no words; no `0`, `o`, `i` or `l`, so nothing to mistake. */
const ALPHABET = '123456789bcdfghjkmnpqrstvwxyz';
const BASE = ALPHABET.length;
const MIN_BODY = 2;

/** The longest short id of a row number that is a safe integer, its check character included. */
const MAX_LENGTH = 12;

/** The character of the alphabet each lookalike is typed for. */
const LOOKALIKE = '1';

function checkOf(values: Array<number>): number {
  // With a prime base every position's weight, and every difference of two neighbours' weights, has an inverse.
  return values.reduce((sum, value, i) => (sum + (i + 1) * value) % BASE, 0);
}

/** The short id of a row's number within its project, counted from 1. */
export function encodeShortId(n: number): string {
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(`Not a row number: ${n}`);
  const values: Array<number> = [];
  for (let rest = n; rest > 0; rest = Math.floor(rest / BASE)) values.unshift(rest % BASE);
  while (values.length < MIN_BODY) values.unshift(0);
  return [...values, checkOf(values)].map((value) => ALPHABET[value]).join('');
}

/** A typed short id in its stored form: lower case, the letters that look like `1` replaced, separators removed. */
export function normalizeShortId(typed: string): string {
  return typed.toLowerCase().replace(/[\s-]/g, '').replace(/[il]/g, LOOKALIKE);
}

/** The row number a short id stands for, or `undefined` when it is mistyped or no short id at all. */
export function decodeShortId(typed: string): number | undefined {
  const normalized = normalizeShortId(typed);
  if (normalized.length > MAX_LENGTH) return undefined;
  const values = [...normalized].map((c) => ALPHABET.indexOf(c));
  if (values.length < MIN_BODY + 1 || values.includes(-1)) return undefined;
  const check = values.pop();
  if (check !== checkOf(values)) return undefined;
  // One form per number: the body carries no padding beyond the shortest length.
  if (values.length > MIN_BODY && values[0] === 0) return undefined;
  const n = values.reduce((sum, value) => sum * BASE + value, 0);
  return n >= 1 && Number.isSafeInteger(n) ? n : undefined;
}

/** Whether a typed text is a short id, whether or not a row has it. */
export function isShortId(typed: string): boolean {
  return decodeShortId(typed) !== undefined;
}
