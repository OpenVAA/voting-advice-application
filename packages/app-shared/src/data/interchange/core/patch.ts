import { z } from 'zod';
import { INTERCHANGE_CLEAR_TOKEN, isClearToken } from './clear';
import { isPlainObject } from '../../utils/isPlainObject';

/**
 * The parts an import's patch schemas are built of.
 */

/** The clear token as a value. */
const ClearTokenSchema = /* @__PURE__ */ z.literal(INTERCHANGE_CLEAR_TOKEN);

/** The issue code the token answers on a value that takes no clear. */
type ClearRefusal = 'clear_required' | 'clear_not_allowed';

/**
 * A schema that refuses the clear token with the given code before checking any other value with `schema`.
 * @param schema - The schema of the value.
 * @param code - `clear_required` where the value cannot be empty, `clear_not_allowed` where it is merged.
 */
export function refusingClear<TSchema extends z.ZodType>(schema: TSchema, code: ClearRefusal) {
  return z
    .unknown()
    .superRefine((value, ctx) => {
      if (isClearToken(value)) ctx.addIssue({ code: 'custom', params: { code } });
    })
    .pipe(schema);
}

/**
 * A schema that accepts the clear token or a value of `schema`.
 * @param schema - The schema of the value.
 */
export function clearable<TSchema extends z.ZodType>(schema: TSchema) {
  return z.union([ClearTokenSchema, schema]);
}

/**
 * A schema of a JSON object that is merged and never cleared: the clear token anywhere in it answers `clear_not_allowed`.
 * @param schema - The schema of the object.
 */
export function mergedObject<TSchema extends z.ZodType>(schema: TSchema) {
  const object = schema.superRefine((value, ctx) => {
    for (const path of clearTokenPaths(value))
      ctx.addIssue({ code: 'custom', path, params: { code: 'clear_not_allowed' } });
  });
  return refusingClear(object, 'clear_not_allowed');
}

/**
 * A schema that refuses an own `__proto__` key anywhere in its input with `invalid_value` before `schema` builds any object.
 * @param schema - The schema of the value.
 */
export function refusingPrototypeKeys<TSchema extends z.ZodType>(schema: TSchema) {
  return z
    .unknown()
    .superRefine((value, ctx) => {
      for (const path of prototypeKeyPaths(value))
        ctx.addIssue({ code: 'custom', path, params: { code: 'invalid_value' } });
    })
    .pipe(schema);
}

/** The paths of every string equal to the clear token in a JSON value, relative to it. */
function clearTokenPaths(value: unknown, path: Array<string | number> = []): Array<Array<string | number>> {
  if (isClearToken(value)) return [path];
  if (Array.isArray(value)) return value.flatMap((entry, index) => clearTokenPaths(entry, [...path, index]));
  if (isPlainObject(value))
    return Object.entries(value).flatMap(([key, entry]) => clearTokenPaths(entry, [...path, key]));
  return [];
}

/** The paths of every own `__proto__` key in a value, relative to it, the key included. */
function prototypeKeyPaths(value: unknown, path: Array<string | number> = []): Array<Array<string | number>> {
  if (Array.isArray(value)) return value.flatMap((entry, index) => prototypeKeyPaths(entry, [...path, index]));
  if (!isPlainObject(value)) return [];
  return Object.keys(value).flatMap((key) =>
    key === '__proto__' ? [[...path, key]] : prototypeKeyPaths(value[key], [...path, key])
  );
}
