import { z } from 'zod';
import { staticSettings } from './staticSettings';
import { StaticSettingsSchema } from './staticSettings.schema';
import { isPlainObject } from '../data/utils/isPlainObject';
import { mergeSettings } from '../utils/mergeSettings';
import type { StaticSettings } from './staticSettings.type';

/**
 * The overlay's label in error messages.
 */
const SOURCE = 'instance/staticSettings.json';

/**
 * Keys an overlay may not set because they are not static settings, each with the sentence naming where the value lives.
 */
const REMOVED_KEYS: Readonly<Record<string, string>> = {
  dataAdapter:
    'the page size is SUPABASE_PAGE_SIZE in the frontend (apps/frontend/src/lib/api/adapters/supabase/pageSize.ts), held equal to PostgREST max_rows',
  publisherLogo: "the logo is the project's app-customization publisherLogo, stored per project"
};

/**
 * Merge an instance overlay over the shipped static settings and validate the result.
 *
 * - The overlay must be a plain object, and it may not set a removed key: `dataAdapter` (the page size is the frontend's `SUPABASE_PAGE_SIZE`, held equal to `max_rows`) or `publisherLogo` (the logo is the project's app-customization `publisherLogo`). Each is refused with a message naming its replacement rather than the schema's generic unknown-key error.
 * - The overlay is merged over `staticSettings` with `mergeSettings`: objects are merged member by member, arrays such as `supportedLocales` are replaced whole, and `__proto__`, `constructor` and `prototype` keys are never merged.
 * - The merged settings are validated with {@link StaticSettingsSchema}, which is strict at every level, so a mistyped key fails.
 *
 * @param overlay - The overlay, as parsed from JSON and not yet checked.
 * @returns The merged and validated settings.
 * @throws An `Error` whose message starts with `instance/staticSettings.json` when the overlay is not an object, sets a removed key, or produces settings the schema rejects, listing each offending path.
 */
export function resolveStaticSettings(overlay: unknown): StaticSettings {
  if (!isPlainObject(overlay)) throw new Error(`${SOURCE} must hold a JSON object`);
  for (const [key, replacement] of Object.entries(REMOVED_KEYS))
    if (Object.hasOwn(overlay, key))
      throw new Error(`${SOURCE} sets ${key}, which is no longer a static setting: ${replacement}`);
  const result = StaticSettingsSchema.safeParse(mergeSettings(staticSettings, overlay));
  if (!result.success)
    throw new Error(`${SOURCE} does not produce valid StaticSettings:\n${z.prettifyError(result.error)}`);
  return result.data;
}
