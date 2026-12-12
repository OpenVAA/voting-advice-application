import { log } from '@openvaa/app-shared';
import { IntlMessageFormat } from 'intl-messageformat';
import { getLocale } from '#lib/paraglide/runtime.js';

type MessageElement = ReturnType<IntlMessageFormat['getAst']>[number];

/** The `type` of an ICU message element that names an argument: argument, number, date, time, select, plural. */
const ARGUMENT_TYPES = new Set([1, 2, 3, 4, 5, 6]);
/** The `type` of an ICU number, date, time or plural (including selectordinal) element, which cannot be formatted from an empty string. */
const REQUIRED_TYPES = new Set([2, 3, 4, 6]);

/** Map of locale -> flat key -> override string (ICU format) */
let overrideMap: Record<string, Record<string, string>> = {};

/**
 * Set overrides for a locale. Called from +layout.ts after loading appCustomization.
 */
export function setOverrides(locale: string, overrides: Record<string, unknown>): void {
  overrideMap[locale] = flattenObject(overrides);
}

/**
 * Clear all overrides (useful for testing).
 */
export function clearOverrides(): void {
  overrideMap = {};
}

/**
 * Get an override for a key, or undefined if no override exists.
 *
 * The override is an ICU message formatted with intl-messageformat; HTML tags in it are kept as literal text and ICU quoting is resolved, so `It''s` renders as `It's`. A plain or select argument the template names but `params` omits, or gives as `null` or `undefined`, renders as an empty string.
 *
 * A template that cannot be parsed or formatted, or whose number, date, time or plural argument is missing, returns undefined, so the caller falls back to the compiled message.
 */
export function getOverride(key: string, params?: Record<string, unknown>): string | undefined {
  const locale = getLocale();
  const overrides = overrideMap[locale];
  if (!overrides || !(key in overrides)) return undefined;

  const template = overrides[key];
  try {
    const format = new IntlMessageFormat(template, locale, undefined, { ignoreTag: true });
    const args = collectArguments(format.getAst());
    if (args.size === 0) return String(format.format());

    const given = Object.fromEntries(Object.entries(params ?? {}).filter(([, value]) => value != null));
    for (const [name, type] of args) {
      if (REQUIRED_TYPES.has(type) && !(name in given)) return undefined;
    }
    const filled = { ...Object.fromEntries([...args.keys()].map((name) => [name, ''])), ...given };
    return String(format.format(filled));
  } catch (err) {
    log.debug('Translation override could not be formatted; falling back to the compiled message', { key, err });
    return undefined;
  }
}

/**
 * The name and element type of every argument in an ICU message, including those nested in select and plural options and in tags.
 */
function collectArguments(
  elements: ReadonlyArray<MessageElement>,
  found = new Map<string, number>()
): Map<string, number> {
  for (const element of elements) {
    if (ARGUMENT_TYPES.has(element.type) && 'value' in element && typeof element.value === 'string') {
      if (!found.has(element.value) || REQUIRED_TYPES.has(element.type)) found.set(element.value, element.type);
    }
    if ('options' in element) {
      for (const option of Object.values(element.options)) collectArguments(option.value, found);
    }
    if ('children' in element) collectArguments(element.children, found);
  }
  return found;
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
