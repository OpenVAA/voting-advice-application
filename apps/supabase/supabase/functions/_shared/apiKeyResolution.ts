/**
 * Which API key an Edge Function runs with, decided from the values of the platform's key variables.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. The environment is read by `apiKeys.ts`, which hands the values here.
 *
 * The platform injects each kind of key twice: as a JSON dictionary of named keys (`SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`), whose `default` entry is the project's key, and under a legacy name (`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). The dictionary is read first. The legacy name is read only when the dictionary gives no key, which is the case on a runtime that does not inject it.
 */

/** The two kinds of API key a function uses: the publishable key acts as the `anon` role, the secret key as the `service_role` role. */
export type ApiKeyKind = 'publishable' | 'secret';

/** The two variables one kind of key is read from. */
export interface ApiKeyVariableNames {
  /** The platform's JSON dictionary of named keys. */
  readonly dictionary: string;
  /** The legacy variable, read only when the dictionary gives no key. */
  readonly legacy: string;
}

/** For each kind of key, the variables it is read from. */
export const API_KEY_VARIABLES: Readonly<Record<ApiKeyKind, ApiKeyVariableNames>> = Object.freeze({
  publishable: Object.freeze({ dictionary: 'SUPABASE_PUBLISHABLE_KEYS', legacy: 'SUPABASE_ANON_KEY' }),
  secret: Object.freeze({ dictionary: 'SUPABASE_SECRET_KEYS', legacy: 'SUPABASE_SERVICE_ROLE_KEY' })
});

/** The values of one kind's two variables, as read from the environment. */
export interface ApiKeyValues {
  /** The dictionary variable's value, or undefined when it is not set. */
  readonly dictionary: string | undefined;
  /** The legacy variable's value, or undefined when it is not set. */
  readonly legacy: string | undefined;
}

/** A resolved key and the name of the variable it came from. */
export interface ResolvedApiKey {
  readonly key: string;
  readonly variable: string;
}

/**
 * The entries of a key dictionary, or none when the value is absent or is not a JSON object.
 *
 * @param raw - The dictionary variable's value
 * @returns The dictionary's entries, in their order
 */
function dictionaryEntries(raw: string | undefined): Array<[string, unknown]> {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return [];
  return Object.entries(parsed);
}

/** Whether a value is a string that is not empty. */
function isKey(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

/**
 * Resolve one kind of key: the dictionary's `default` entry when it is a non-empty string, else the legacy variable when it is not empty.
 *
 * A dictionary that is absent, empty, not JSON, not an object, or whose `default` is missing, empty or not a string gives no key, so the legacy variable is read.
 *
 * @param kind - The kind of key
 * @param values - The values of the kind's two variables
 * @returns The key and the name of the variable it came from
 * @throws {Error} Naming both variables, and no value, when neither gives a key
 */
export function resolveApiKey(kind: ApiKeyKind, values: ApiKeyValues): ResolvedApiKey {
  const names = API_KEY_VARIABLES[kind];
  const fromDictionary = dictionaryEntries(values.dictionary).find(([name]) => name === 'default')?.[1];
  if (isKey(fromDictionary)) return { key: fromDictionary, variable: names.dictionary };
  if (isKey(values.legacy)) return { key: values.legacy, variable: names.legacy };
  throw new Error(`No ${kind} key is set: neither ${names.dictionary} has a default key nor ${names.legacy} is set.`);
}

/**
 * Every key that acts as the `service_role` role: each non-empty string of the secret dictionary, under any name, each once. The legacy service-role key is listed only when the dictionary gives no key, the same fallback {@link resolveApiKey} applies, because the runtime keeps injecting it after the legacy keys are disabled.
 *
 * @param values - The values of the secret dictionary and the legacy service-role variable
 * @returns The dictionary's keys, else the legacy key alone; empty when neither variable gives one
 */
export function privilegedKeyList(values: ApiKeyValues): Array<string> {
  const keys = dictionaryEntries(values.dictionary)
    .map(([, value]) => value)
    .filter(isKey);
  if (keys.length === 0 && isKey(values.legacy)) keys.push(values.legacy);
  return [...new Set(keys)];
}

/**
 * A key reader that logs, on the first successful read of each kind, the name of the variable the key came from.
 *
 * The line names a variable and nothing else, so a deployment's logs tell whether a function runs on a dictionary or on the legacy fallback without showing a key, a part of one or its length.
 *
 * @param log - Writes one log line
 * @returns A function that resolves one kind of key, as {@link resolveApiKey} does, and returns the key
 */
export function apiKeyReader(log: (line: string) => void): (kind: ApiKeyKind, values: ApiKeyValues) => string {
  const logged = new Set<ApiKeyKind>();
  return (kind, values) => {
    const { key, variable } = resolveApiKey(kind, values);
    if (!logged.has(kind)) {
      logged.add(kind);
      log(`[api-keys] the ${kind} key is read from ${variable}`);
    }
    return key;
  };
}
