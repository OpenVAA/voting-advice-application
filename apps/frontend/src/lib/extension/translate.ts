import { t as upstreamT } from '#lib/i18n/index.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { ExtensionMessageKey } from './types';

/**
 * Translates an upstream message key or a key of a downstream's own `ext.` namespace, through the same function as the rest of the app: a runtime translation override first, then the compiled message, else the key itself.
 * @param key - A `TranslationKey`, or a key beginning `ext.`.
 * @param params - The values of the message's placeholders.
 * @returns The translated text, or `key` when no message has it.
 */
export function t(key: TranslationKey | ExtensionMessageKey, params?: Record<string, unknown>): string {
  // reason: `TranslationKey` lists the upstream catalogue only; an `ext.` key is looked up by the same override and compiled-message path, which answers an unknown key with the key itself.
  return upstreamT(key as TranslationKey, params);
}
