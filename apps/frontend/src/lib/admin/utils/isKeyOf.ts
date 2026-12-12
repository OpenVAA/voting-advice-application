/**
 * Whether `key` is an own key of `record`, so a name every object inherits is none.
 * @param record - The record to look in.
 * @param key - The key to look for.
 * @returns `true` when `record` has `key` as an own property.
 */
export function isKeyOf<TRecord extends object>(record: TRecord, key: string): key is Extract<keyof TRecord, string> {
  return Object.hasOwn(record, key);
}
