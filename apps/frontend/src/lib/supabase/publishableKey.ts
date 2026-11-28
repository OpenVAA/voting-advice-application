import { constants } from '$lib/utils/constants';

/**
 * Resolve the public Supabase key every client factory is created with.
 * @returns The key as `constants` holds it.
 */
export function resolvePublishableKey(): string {
  return constants.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
}
