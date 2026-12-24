import { isPlainObject } from '../utils/isPlainObject';

/**
 * The walk over the localized records of a question's `custom_data`.
 */

/** The paths, within a question's `custom_data`, of the values that are records keyed by locale; `fillingInfo` and the range labels may also be stored as a plain string. */
export const LOCALIZED_CUSTOM_DATA_PATHS = [
  ['infoSections'],
  ['terms'],
  ['arguments'],
  ['fillingInfo'],
  ['rangeLabels', 'top'],
  ['rangeLabels', 'bottom']
] as const;

/** One of {@link LOCALIZED_CUSTOM_DATA_PATHS}. */
type LocalizedCustomDataPath = (typeof LOCALIZED_CUSTOM_DATA_PATHS)[number];

/** One of {@link LOCALIZED_CUSTOM_DATA_PATHS}, joined with `.`. */
export type LocalizedCustomDataKey = JoinedPath<LocalizedCustomDataPath>;

type JoinedPath<TPath> = TPath extends readonly [infer TKey extends string]
  ? TKey
  : TPath extends readonly [infer TKey extends string, infer TChild extends string]
    ? `${TKey}.${TChild}`
    : never;

/** The replacement of one localized record; `key` is its path joined with `.`. */
type LocalizedRecordCallback = (
  value: Record<string, unknown>,
  path: ReadonlyArray<string>,
  key: LocalizedCustomDataKey
) => Record<string, unknown> | undefined;

/**
 * A copy of a question's `custom_data` with the localized record at each of {@link LOCALIZED_CUSTOM_DATA_PATHS} replaced by `fn`'s result.
 *
 * A record `fn` answers `undefined` for is left out, and so is an object that this leaves empty. An absent or `null` record is given to `fn` as an empty one and set only when the result holds a locale. A value of any other kind, such as a plain string, is kept as it is.
 * @param customData - The `custom_data` of a question.
 * @param fn - The replacement of one localized record.
 */
export function mapLocalizedCustomData(
  customData: Record<string, unknown>,
  fn: LocalizedRecordCallback
): Record<string, unknown> {
  let result = { ...customData };
  for (const path of LOCALIZED_CUSTOM_DATA_PATHS)
    result = mapAtPath(result, path, (value) => fn(value, path, path.join('.') as LocalizedCustomDataKey)) ?? {};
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
