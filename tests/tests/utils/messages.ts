import fs from 'fs';
import path from 'path';
import { TESTS_DIR } from './testsDir';
import { escapeRegExp } from '../../../apps/frontend/src/lib/utils/regexp';
import { MESSAGES_RELATIVE_PATH } from '../support/preflight';

/**
 * The message catalogue, read by fixtures and specs so that they assert the application's copy rather than a copied string a copy edit would leave stale.
 */
const MESSAGES_DIR = path.join(TESTS_DIR, '../..', MESSAGES_RELATIVE_PATH);

/** The namespaces already read, by `<locale>/<file>`. */
const namespaces = new Map<string, Record<string, unknown>>();

/**
 * The messages of one catalogue file, under its single top-level key.
 *
 * @param file - The file's name under `apps/frontend/messages/<locale>`, without `.json`; it is also the namespace the file holds.
 * @param locale - The locale whose folder holds the file.
 */
export function messagesOf(file: string, locale = 'en'): Record<string, unknown> {
  const cacheKey = `${locale}/${file}`;
  const cached = namespaces.get(cacheKey);
  if (cached) return cached;
  const source = JSON.parse(fs.readFileSync(path.join(MESSAGES_DIR, locale, `${file}.json`), 'utf8')) as Record<
    string,
    unknown
  >;
  const namespace = source[file];
  if (!isRecord(namespace)) throw new Error(`${cacheKey}.json holds no namespace ${file}`);
  namespaces.set(cacheKey, namespace);
  return namespace;
}

/**
 * One message of a catalogue file.
 *
 * @param file - The file's name under `apps/frontend/messages/<locale>`, without `.json`.
 * @param key - The message's key inside the file's namespace; dots walk into nested groups, as in `usageData.title`.
 * @param locale - The locale whose folder holds the file.
 */
export function messageOf(file: string, key: string, locale = 'en'): string {
  let value: unknown = messagesOf(file, locale);
  for (const part of key.split('.')) value = isRecord(value) ? value[part] : undefined;
  if (typeof value !== 'string') throw new Error(`${locale}/${file}.json holds no message ${key}`);
  return value;
}

/** A pattern that matches `text` literally. */
export function literal(text: string, flags = ''): RegExp {
  return new RegExp(escapeRegExp(text), flags);
}

/**
 * A message with its placeholders filled, as the application fills them.
 *
 * @param message - The message, as {@link messageOf} answers it.
 * @param values - The value of each placeholder, by its name.
 * @throws Error if a placeholder of the message is left without a value.
 */
export function fillMessage(message: string, values: Record<string, string | number>): string {
  const filled = message.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in values ? String(values[name]) : placeholder
  );
  const unfilled = /\{\w+\}/.exec(filled);
  if (unfilled) throw new Error(`fillMessage: no value for ${unfilled[0]} in "${message}"`);
  return filled;
}

/**
 * One message of a catalogue file that varies with a count, filled for that count: the variant written for exactly `count` when there is one, else the general one.
 *
 * @param file - The file's name under `apps/frontend/messages/<locale>`, without `.json`.
 * @param key - The message's key inside the file's namespace; dots walk into nested groups.
 * @param count - The count the message is for.
 * @param values - The values of the message's other placeholders.
 * @param locale - The locale whose folder holds the file.
 */
export function pluralMessageOf(
  file: string,
  key: string,
  count: number,
  values: Record<string, string | number> = {},
  locale = 'en'
): string {
  let value: unknown = messagesOf(file, locale);
  for (const part of key.split('.')) value = isRecord(value) ? value[part] : undefined;
  const match = Array.isArray(value) && isRecord(value[0]) ? value[0].match : undefined;
  const variant = isRecord(match) ? (match[`count=${count}`] ?? match['count=*']) : undefined;
  if (typeof variant !== 'string') throw new Error(`${locale}/${file}.json holds no count-varying message ${key}`);
  return fillMessage(variant, { ...values, count });
}

/**
 * A catalogue message that varies with one or more of its inputs, filled for them: the first variant each of whose conditions names the input's value or `*`.
 *
 * @param file - The file's name under `apps/frontend/messages/<locale>`, without `.json`.
 * @param key - The message's key inside the file's namespace; dots walk into nested groups.
 * @param values - The value of every input and placeholder, by name.
 * @param locale - The locale whose folder holds the file.
 * @throws Error when the key holds no varying message or no variant matches.
 */
export function selectedMessageOf(
  file: string,
  key: string,
  values: Record<string, string | number>,
  locale = 'en'
): string {
  let value: unknown = messagesOf(file, locale);
  for (const part of key.split('.')) value = isRecord(value) ? value[part] : undefined;
  const match = Array.isArray(value) && isRecord(value[0]) ? value[0].match : undefined;
  if (!isRecord(match)) throw new Error(`${locale}/${file}.json holds no varying message ${key}`);
  for (const [conditions, variant] of Object.entries(match)) {
    const matches = conditions.split(',').every((condition) => {
      const [name, expected] = condition.trim().split('=');
      return expected === '*' || String(values[name]) === expected;
    });
    if (matches && typeof variant === 'string') return fillMessage(variant, values);
  }
  throw new Error(`${locale}/${file}.json: no variant of ${key} matches ${JSON.stringify(values)}`);
}

/** The catalogue locales: the names of the locale folders of the message catalogue, sorted. */
export function catalogueLocales(): ReadonlyArray<string> {
  return fs
    .readdirSync(MESSAGES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
