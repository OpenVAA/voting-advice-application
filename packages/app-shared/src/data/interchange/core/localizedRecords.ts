import { isPlainObject } from '../../utils/isPlainObject';

/**
 * The walk over the records keyed by locale inside a JSON object.
 */

/** The replacement of one record keyed by locale, at its path within the object. */
type LocalizedRecordCallback = (
  value: Record<string, unknown>,
  path: ReadonlyArray<string>
) => Record<string, unknown> | undefined;

/**
 * A copy of an object with the record at each path replaced by `fn`'s result.
 *
 * A record `fn` answers `undefined` for is left out, and so is an object that this leaves empty. An absent or `null` record is given to `fn` as an empty one and set only when the result holds a locale. A value of any other kind, such as a plain string, is kept as it is.
 * @param object - The object.
 * @param paths - The paths of its records keyed by locale.
 * @param fn - The replacement of one record.
 */
export function mapLocalizedRecords(
  object: Record<string, unknown>,
  paths: ReadonlyArray<ReadonlyArray<string>>,
  fn: LocalizedRecordCallback
): Record<string, unknown> {
  let result = { ...object };
  for (const path of paths) result = mapAtPath(result, path, (value) => fn(value, path)) ?? {};
  return result;
}

/** A copy of `container` with the record at `path` replaced by `fn`'s result, or `undefined` when removing the record leaves the container empty. */
function mapAtPath(
  container: Record<string, unknown>,
  [key, ...rest]: ReadonlyArray<string>,
  fn: (value: Record<string, unknown>) => Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  const stored = container[key];
  const value = stored ?? {};
  if (!isPlainObject(value)) return container;
  const mapped = rest.length ? mapAtPath(value, rest, fn) : fn(value);
  if (mapped && (stored || Object.keys(mapped).length)) return { ...container, [key]: mapped };
  if (!stored) return container;
  const { [key]: _, ...others } = container;
  return Object.keys(others).length ? others : undefined;
}
