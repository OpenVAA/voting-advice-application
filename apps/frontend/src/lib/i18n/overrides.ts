import { log } from '@openvaa/app-shared';
import { IntlMessageFormat } from 'intl-messageformat';
import { getLocale } from '$lib/paraglide/runtime';

/** Map of locale -> flat key -> override string (ICU format) */
let overrideMap: Record<string, Record<string, string>> = {};

/**
 * The key prefixes no deployment may override. The privacy notice texts are chosen to describe the live analytics configuration, and an override could make them contradict it.
 */
export const PROTECTED_OVERRIDE_PREFIXES: ReadonlyArray<string> = ['privacy.notice.'];

/**
 * Set overrides for a locale. Called from +layout.ts after loading appCustomization. Keys under {@link PROTECTED_OVERRIDE_PREFIXES} are dropped.
 */
export function setOverrides(locale: string, overrides: Record<string, unknown>): void {
  const flat = flattenObject(overrides);
  let dropped = 0;
  for (const key of Object.keys(flat)) {
    if (PROTECTED_OVERRIDE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      delete flat[key];
      dropped++;
    }
  }
  if (dropped > 0) log.debug('Dropped translation overrides of protected keys', { count: dropped });
  overrideMap[locale] = flat;
}

/**
 * Clear all overrides (useful for testing).
 */
export function clearOverrides(): void {
  overrideMap = {};
}

/**
 * Get an override for a key, or undefined if no override exists.
 * Parses ICU format strings with intl-messageformat.
 */
export function getOverride(key: string, params?: Record<string, unknown>): string | undefined {
  const locale = getLocale();
  const overrides = overrideMap[locale];
  if (!overrides || !(key in overrides)) return undefined;

  const template = overrides[key];
  if (!params || Object.keys(params).length === 0) return template;

  try {
    return new IntlMessageFormat(template, locale).format(params) as string;
  } catch {
    return template;
  }
}

/** Flatten nested object to dot-notation keys */
function flattenObject(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      result[fullKey] = value;
    } else if (typeof value === 'object' && value !== null) {
      Object.assign(result, flattenObject(value as Record<string, unknown>, fullKey));
    }
  }
  return result;
}
