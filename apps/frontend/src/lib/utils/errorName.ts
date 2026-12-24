/**
 * The `name` of an error-like value.
 *
 * @param value - Any value.
 * @returns The name when the value is an object with a string `name`, otherwise `undefined`.
 */
export function errorName(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { name } = value as { name?: unknown };
  return typeof name === 'string' ? name : undefined;
}
