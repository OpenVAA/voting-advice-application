import { isPlainObject } from '../../utils/isPlainObject';

/**
 * The dotted-path columns of the table form of an interchange format.
 *
 * A dotted column names one value inside an item's JSON column: `choices.<id>.label.<locale>` and `choices.<id>.normalizableValue` a key of the choice whose `String(id)` is `<id>`, and `<field>.<key>[.<key>…]`, such as `custom_data.a.b` or `color.dark`, a key path of a JSON object field. A choice column is parsed from the right, because a choice id may contain `.` while a locale never does. An object path is split on every `.`, so an object key containing `.`, an empty key and an unsafe key (`__proto__`, `constructor`, `prototype`) are never expanded into a column: they stay in the JSON cell. Arrays are never expanded.
 */

/** A parsed dotted column header. */
export type InterchangeDottedColumn =
  | { root: 'choices'; choiceId: string; key: 'label'; locale: string }
  | { root: 'choices'; choiceId: string; key: 'normalizableValue' }
  | { root: string; choiceId?: undefined; path: Array<string> };

/** One value read from a dotted column of a row. */
export type InterchangePathValue = {
  /** The JSON column the value belongs to. */
  root: string;
  /** For a choice column, the `String(id)` of the choice. */
  choiceId?: string;
  /** For a choice column, the choice key. */
  key?: 'label' | 'normalizableValue';
  /** For a choice label column, its locale. */
  locale?: string;
  /** The path below the root: `[choiceId, key]` or `[choiceId, 'label', locale]` for a choice column, the key path for an object column. */
  path: ReadonlyArray<string>;
  /** The decoded value: a text or the clear token for a label, a number for a `normalizableValue`, any JSON value for an object path. */
  value: unknown;
  /** The header text of the column. */
  column: string;
};

const CHOICE_LABEL_COLUMN = /^choices\.(.+)\.label\.([^.]+)$/;
const CHOICE_VALUE_COLUMN = /^choices\.(.+)\.normalizableValue$/;
const OBJECT_PATH_COLUMN = /^([^.]+)\.(.+)$/;

/** The object keys a path never writes, since writing them would reach an object's prototype. */
const UNSAFE_KEYS: ReadonlyArray<string> = ['__proto__', 'constructor', 'prototype'];

/**
 * Whether a path segment may be written by {@link setPath}.
 * @param key - A path segment.
 */
export function isSafePathKey(key: string): boolean {
  return !UNSAFE_KEYS.includes(key);
}

/** Whether an object key can be written as a segment of a dotted column. */
function isExpandableKey(key: string): boolean {
  return key !== '' && !key.includes('.') && isSafePathKey(key);
}

/**
 * Parse a dotted column header.
 * @param text - A header text.
 * @param roots - The fields a dotted column may name: `choices` for the choice columns, and the JSON objects.
 * @returns What the column names, or `undefined` when the text is not a dotted column, such as a localized column `name.fi` or a JSON column `choices`.
 */
export function parsePathColumn(text: string, roots: ReadonlyArray<string>): InterchangeDottedColumn | undefined {
  if (roots.includes('choices')) {
    const label = CHOICE_LABEL_COLUMN.exec(text);
    if (label) return { root: 'choices', choiceId: label[1], key: 'label', locale: label[2] };
    const value = CHOICE_VALUE_COLUMN.exec(text);
    if (value) return { root: 'choices', choiceId: value[1], key: 'normalizableValue' };
  }
  const object = OBJECT_PATH_COLUMN.exec(text);
  if (!object || object[1] === 'choices' || !roots.includes(object[1])) return undefined;
  const path = object[2].split('.');
  if (path.some((segment) => segment === '')) return undefined;
  return { root: object[1], path };
}

/**
 * Set an own, enumerable key on an object, also when the key is `__proto__`, so that no key reaches the object's prototype.
 * @param target - The object to write.
 * @param key - The key.
 * @param value - The value.
 */
export function defineKey(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

/**
 * Expand an object into its leaf paths. A nested non-empty object is expanded into its keys; an array, a scalar and `null` are leaves; an empty object and a key that cannot be a column segment (containing `.`, empty or unsafe) stay in the residue, under their parent keys.
 * @param object - A JSON object.
 * @returns The leaves in key order, and the residue that stays in the JSON cell.
 */
export function expandObjectPaths(object: Record<string, unknown>): {
  leaves: Array<[Array<string>, unknown]>;
  residue: Record<string, unknown>;
} {
  const leaves: Array<[Array<string>, unknown]> = [];
  const residue = expandInto(object, [], leaves);
  return { leaves, residue };
}

/** The residue of one object level, pushing its leaves. */
function expandInto(
  object: Record<string, unknown>,
  prefix: Array<string>,
  leaves: Array<[Array<string>, unknown]>
): Record<string, unknown> {
  const residue: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(object)) {
    if (!isExpandableKey(key) || (isPlainObject(value) && Object.keys(value).length === 0)) {
      defineKey(residue, key, value);
    } else if (isPlainObject(value)) {
      const nested = expandInto(value, [...prefix, key], leaves);
      if (Object.keys(nested).length) defineKey(residue, key, nested);
    } else {
      leaves.push([[...prefix, key], value]);
    }
  }
  return residue;
}

/**
 * Read the value at a path.
 * @param object - Any value.
 * @param path - The keys to follow.
 * @returns The value, or `undefined` when a key is missing or a step is not an object.
 */
export function getPath(object: unknown, path: ReadonlyArray<string>): unknown {
  let current = object;
  for (const key of path) {
    if (!isPlainObject(current) || !Object.hasOwn(current, key)) return undefined;
    current = current[key];
  }
  return current;
}

/**
 * Write a value at a path into a copy of an object. Every object along the path is copied; a missing step or one that is not an object becomes a new object.
 * @param object - The object to copy; it is not changed.
 * @param path - The keys to follow, at least one.
 * @param value - The value to write.
 * @returns The new object.
 * @throws When a segment is `__proto__`, `constructor` or `prototype`.
 */
export function setPath(
  object: Record<string, unknown>,
  path: ReadonlyArray<string>,
  value: unknown
): Record<string, unknown> {
  const unsafe = path.find((key) => !isSafePathKey(key));
  if (unsafe !== undefined) throw new Error(`Refusing to write the path segment ${unsafe}`);
  const [key, ...rest] = path;
  const copy: Record<string, unknown> = { ...object };
  if (!rest.length) copy[key] = value;
  else {
    const next = Object.hasOwn(object, key) ? object[key] : undefined;
    copy[key] = setPath(isPlainObject(next) ? next : {}, rest, value);
  }
  return copy;
}

/**
 * Whether two JSON values are equal: objects by their keys regardless of order, arrays in order.
 * @param a - A JSON value.
 * @param b - A JSON value.
 */
export function isEqualJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => isEqualJson(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.hasOwn(b, key) && isEqualJson(a[key], b[key]));
}
