import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { z } from 'zod';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';

/** The id of a stored row. */
export const IdSchema = z.string().refine(isCanonicalUuid, 'Not a uuid');

/** A candidate or a party. */
export const ContestantSchema = z.strictObject({ type: z.enum(SERVED_ENTITY_TYPES), id: IdSchema });

/** The version a row was read at, which a write names so that it never replaces a newer one. */
export const VersionSchema = z.string().trim().min(1);

/** A text in several languages by locale. An empty text removes the locale's; a locale left out keeps its own. */
export const LocalizedTextsSchema = z.record(z.string(), z.string().trim());

/** A stored row, by its id alone. */
export const RowSchema = z.strictObject({ id: IdSchema });

/** A stored row at the version it was read at. */
export const VersionedRowSchema = RowSchema.extend({ version: VersionSchema });

/** The longest address taken, as the Edge Function's contract bounds it. */
const MAX_EMAIL_LENGTH = 254;

/** An address under the Edge Function's rules: trimmed, lower-cased, exactly one `@` with text on both sides, no whitespace, bounded. */
export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(MAX_EMAIL_LENGTH)
  .regex(/^[^\s@]+@[^\s@]+$/);

/**
 * A version that is itself data, such as the stored values a form was filled from, which the pages carry as JSON.
 * @param schema - The schema of what the JSON holds.
 */
export function jsonVersionSchema<TSchema extends z.ZodType>(schema: TSchema) {
  return z
    .string()
    .transform((value, context): unknown => {
      try {
        return JSON.parse(value);
      } catch {
        context.addIssue({ code: 'custom', message: 'Not JSON' });
        return z.NEVER;
      }
    })
    .pipe(schema);
}
