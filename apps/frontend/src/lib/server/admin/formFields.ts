import type { z } from 'zod';

/**
 * The version a form was loaded with, as received.
 * @param form - The posted form.
 * @param field - The field that carries the version.
 * @returns The version, or null when the field is absent or blank.
 */
export function versionOf(form: FormData, field = 'expectedVersion'): string | null {
  const value = form.get(field);
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * A form field parsed as JSON and checked with a schema.
 * @param value - The field's value.
 * @param schema - The schema the parsed value must pass.
 * @param maxLength - The longest text parsed, in characters; no limit when absent.
 * @returns The parsed value, or null when the field is missing, not text, too long, not JSON or refused by the schema.
 */
export function jsonFieldOf<TSchema extends z.ZodType>(
  value: FormDataEntryValue | null,
  schema: TSchema,
  maxLength?: number
): z.infer<TSchema> | null {
  if (typeof value !== 'string' || (maxLength !== undefined && value.length > maxLength)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  const result = schema.safeParse(parsed);
  return result.success ? result.data : null;
}
