import { isPluralElement, isSelectElement, TYPE } from '@formatjs/icu-messageformat-parser';
import { log } from '@openvaa/app-shared';
import { IntlMessageFormat } from 'intl-messageformat';
import { getLocale } from '#lib/paraglide/runtime.js';
import { currentI18nScope } from './scope';
import type { PluralElement, PluralOrSelectOption, SelectElement } from '@formatjs/icu-messageformat-parser';

type MessageElement = ReturnType<IntlMessageFormat['getAst']>[number];

/** The `type` of an ICU message element that names an argument. */
export const ARGUMENT_TYPES: ReadonlySet<TYPE> = new Set([
  TYPE.argument,
  TYPE.number,
  TYPE.date,
  TYPE.time,
  TYPE.select,
  TYPE.plural
]);
/** The `type` of an ICU number, date, time or plural (including selectordinal) element, which cannot be formatted from an empty string. */
export const REQUIRED_TYPES: ReadonlySet<TYPE> = new Set([TYPE.number, TYPE.date, TYPE.time, TYPE.plural]);

/** The locale, key and template of each override already logged as unformattable, so that `t()`, called on every render, logs each one once per process. */
const reportedUnformattable = new Set<string>();

/**
 * Set the overrides of a locale in the current scope, replacing that locale's earlier ones. Called from the root `+layout.ts` after loading the app customization.
 * @param locale - The locale the overrides are shown in.
 * @param overrides - The overrides by key.
 * @param textLocales - The locale of each override that is written in another one, by key.
 */
export function setOverrides(
  locale: string,
  overrides: Record<string, unknown>,
  textLocales: Record<string, string> = {}
): void {
  const scope = currentI18nScope();
  if (!scope) return;
  scope.overrides[locale] = flattenObject(overrides);
  scope.overrideLocales = { ...scope.overrideLocales, [locale]: textLocales };
}

/**
 * Clear every override of the current scope.
 */
export function clearOverrides(): void {
  const scope = currentI18nScope();
  if (!scope) return;
  scope.overrides = {};
  scope.overrideLocales = {};
}

/**
 * The `lang` of the element that shows the text of a key: the locale of an override that is written in another language than the page, else `undefined`.
 */
export function overrideLang(key: string): string | undefined {
  return currentI18nScope()?.overrideLocales?.[getLocale()]?.[key];
}

/**
 * Get an override for a key, or undefined if no override exists.
 *
 * The override is an ICU message formatted with intl-messageformat in the locale it is written in; HTML tags in it are kept as literal text and ICU quoting is resolved, so `It''s` renders as `It's`. A plain or select argument the template names but `params` omits, or gives as `null` or `undefined`, renders as an empty string.
 *
 * A template that cannot be parsed or formatted, or that needs a missing number, date, time or plural argument in the branches the params select, returns undefined, so the caller falls back to the compiled message. One that cannot be parsed or formatted is also logged at warn with its key, never with the params, once per locale, key and template.
 */
export function getOverride(key: string, params?: Record<string, unknown>): string | undefined {
  const locale = getLocale();
  const overrides = currentI18nScope()?.overrides[locale];
  if (!overrides || !(key in overrides)) return undefined;

  const template = overrides[key];
  const textLocale = overrideLang(key) ?? locale;
  let format: IntlMessageFormat;
  try {
    format = new IntlMessageFormat(template, textLocale, undefined, { ignoreTag: true });
  } catch (err) {
    // A parse error describes the template alone, which is configuration, so its message is logged.
    return warnUnformattable(locale, key, template, err instanceof Error ? `${err.name}: ${err.message}` : String(err));
  }
  try {
    const given = Object.fromEntries(Object.entries(params ?? {}).filter(([, value]) => value != null));
    const args = collectArguments(format.getAst(), { given, locale: textLocale });
    if (args.size === 0) return String(format.format());

    for (const [name, type] of args) {
      if (REQUIRED_TYPES.has(type) && !(name in given)) return undefined;
    }
    const filled = { ...Object.fromEntries([...args.keys()].map((name) => [name, ''])), ...given };
    return String(format.format(filled));
  } catch (err) {
    // A format error's message may quote an argument's value, so only its name and code are logged.
    return warnUnformattable(locale, key, template, describeWithoutMessage(err));
  }
}

/**
 * Log at warn that the override of `key` could not be formatted, unless the same template of that key and locale has been logged before.
 * @param locale - The locale of the override.
 * @param key - The overridden message key.
 * @param template - The override's template, which tells a corrected override from the one logged.
 * @param error - A description of the error that carries no argument value.
 * @returns `undefined`, so that the caller falls back to the compiled message.
 */
function warnUnformattable(locale: string, key: string, template: string, error: string): undefined {
  const reported = JSON.stringify([locale, key, template]);
  if (reportedUnformattable.has(reported)) return undefined;
  reportedUnformattable.add(reported);
  log.warn('Translation override could not be formatted; falling back to the compiled message', { key, error });
  return undefined;
}

/**
 * Describe an error by its name and, for an intl-messageformat error, its code, leaving out its message.
 */
function describeWithoutMessage(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  const code = 'code' in err && typeof err.code === 'string' ? ` ${err.code}` : '';
  return `${err.name}${code}`;
}

/** The arguments given to an ICU message, without the nullish ones, and the locale whose plural rules select an option. */
type GivenArguments = { given: Record<string, unknown>; locale: string };

/**
 * The name and element type of every argument in an ICU message, including those nested in tags and in select and plural options. An argument read both as a plain one and as a number, date, time or plural has the latter type.
 * @param elements - The elements of the message.
 * @param selection - The arguments given: only the options they select are read. Without it, every option is.
 * @param found - The arguments found so far, which the result extends.
 */
export function collectArguments(
  elements: ReadonlyArray<MessageElement>,
  selection?: GivenArguments,
  found = new Map<string, TYPE>()
): Map<string, TYPE> {
  for (const element of elements) {
    if (ARGUMENT_TYPES.has(element.type) && 'value' in element && typeof element.value === 'string') {
      if (!found.has(element.value) || REQUIRED_TYPES.has(element.type)) found.set(element.value, element.type);
    }
    if (isSelectElement(element) || isPluralElement(element)) {
      const read = selection ? selectedOptions(element, selection) : Object.values(element.options);
      for (const { value } of read) collectArguments(value, selection, found);
    }
    if ('children' in element) collectArguments(element.children, selection, found);
  }
  return found;
}

/**
 * The option intl-messageformat formats for a select or plural element: the one named by the value (`=n` for a plural), else the plural category's, else `other`.
 * @returns A list of the option, empty for a plural without a value.
 */
function selectedOptions(
  element: SelectElement | PluralElement,
  { given, locale }: GivenArguments
): Array<PluralOrSelectOption> {
  let keys: Array<string>;
  if (isSelectElement(element)) {
    keys = [String(given[element.value] ?? '')];
  } else if (element.value in given) {
    const value = given[element.value];
    const category = new Intl.PluralRules(locale, { type: element.pluralType }).select(Number(value) - element.offset);
    keys = [`=${value}`, category];
  } else {
    return [];
  }
  const key = [...keys, 'other'].find((name) => Object.hasOwn(element.options, name));
  return key === undefined ? [] : [element.options[key]];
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
