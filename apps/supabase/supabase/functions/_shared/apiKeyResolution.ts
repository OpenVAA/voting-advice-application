/**
 * Which API key an Edge Function runs with, decided from the values of the platform's key variables.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. The environment is read by `apiKeys.ts`, which hands the values here.
 *
 * The platform injects each kind of key twice: as a JSON dictionary of named keys (`SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`) and under a legacy name (`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Which entry of the dictionary is the project's key is configuration: the project's own variables `FUNCTIONS_PUBLISHABLE_KEY_NAME` and `FUNCTIONS_SECRET_KEY_NAME` name it, so a key can be rotated by creating one under a new name and pointing the variable at it. The named entry is read first. The legacy name is read only when the dictionary holds no key at all, which is the case on a runtime that does not inject the dictionary. A dictionary that holds keys but none under the configured name is a misconfiguration, and reading a key then throws an error naming the name variable, the entry and the dictionary.
 */

/** The two kinds of API key a function uses: the publishable key acts as the `anon` role, the secret key as the `service_role` role. */
export type ApiKeyKind = 'publishable' | 'secret';

/** The values of one kind's variables, as read from the environment. */
export interface ApiKeyValues {
  /** The dictionary variable's value, or undefined when it is not set. */
  readonly dictionary: string | undefined;
  /** The legacy variable's value, or undefined when it is not set. */
  readonly legacy: string | undefined;
  /** The name of the dictionary entry that holds the key. */
  readonly entry: string;
}

/** A resolved key, the name of the variable it came from and, for a dictionary, the entry. */
export interface ResolvedApiKey {
  readonly key: string;
  readonly variable: string;
  /** The dictionary entry the key came from; absent when it came from the legacy variable. */
  readonly entry?: string;
}

/**
 * A key reader that logs, on the first successful read of each kind from each source, the name of the variable the key came from and, for a dictionary, the entry.
 *
 * A source is a kind, a variable and an entry, so a change of the configured entry within a worker's life is logged again. The line names a variable and an entry and nothing else, so a deployment's logs tell which key a function runs on without showing a key, a part of one or its length.
 *
 * @param log - Writes one log line
 * @returns A function that resolves one kind of key, as {@link resolveApiKey} does, and returns the key
 */
export function apiKeyReader(log: (line: string) => void): (kind: ApiKeyKind, values: ApiKeyValues) => string {
  const logged = new Set<string>();
  return (kind, values) => {
    const { key, variable, entry } = resolveApiKey(kind, values);
    const source = JSON.stringify([kind, variable, entry ?? null]);
    if (!logged.has(source)) {
      logged.add(source);
      log(`[api-keys] the ${kind} key is read from ${variable}${entry === undefined ? '' : ` entry ${entry}`}`);
    }
    return key;
  };
}

/**
 * Resolve one kind of key: the dictionary's entry named by `values.entry`, else the legacy variable when the dictionary holds no key at all.
 *
 * An entry holds a key when its value is a non-empty string. A dictionary that is absent, empty, not JSON, not an object, or whose entries hold no key gives no key, so the legacy variable is read. A dictionary that holds keys but none under `values.entry` is a misconfiguration, and the legacy variable is not read.
 *
 * @param kind - The kind of key
 * @param values - The values of the kind's two key variables and the configured entry name
 * @returns The key, the name of the variable it came from and, for a dictionary, the entry
 * @throws {Error} Naming the name variable, the entry and the dictionary, and no value, when the dictionary holds keys but none under the configured entry
 * @throws {Error} Naming the name variable, the entry, the dictionary and the legacy variable, and no value, when neither gives a key
 */
export function resolveApiKey(kind: ApiKeyKind, values: ApiKeyValues): ResolvedApiKey {
  const names = API_KEY_VARIABLES[kind];
  const keys = dictionaryKeys(values.dictionary);
  if (keys.length > 0) {
    const fromDictionary = keys.find(([entry]) => entry === values.entry)?.[1];
    if (fromDictionary !== undefined) return { key: fromDictionary, variable: names.dictionary, entry: values.entry };
    throw new Error(
      `No ${kind} key is set: ${names.dictionary} holds keys, but none in the entry ${names.entry} names (${values.entry}).`
    );
  }
  if (isKey(values.legacy)) return { key: values.legacy, variable: names.legacy };
  throw new Error(
    `No ${kind} key is set: ${names.dictionary} has no key in the entry ${names.entry} names (${values.entry}), and ${names.legacy} is not set.`
  );
}

/**
 * The service-role keys a caller may present: the configured secret key and, when it is set and different, the legacy service-role key the platform also injects. The database's trigger presents whichever of the two its `storage_config` holds, which may be either kind.
 *
 * @param values - `secret`, the key {@link resolveApiKey} resolved for the secret kind; `legacyServiceRole`, the legacy variable's value or undefined
 * @returns The keys, the secret key first, never empty and never holding an empty key
 */
export function serviceRoleCandidates(values: {
  secret: string;
  legacyServiceRole: string | undefined;
}): Array<string> {
  const candidates = [values.secret];
  if (isKey(values.legacyServiceRole) && values.legacyServiceRole !== values.secret)
    candidates.push(values.legacyServiceRole);
  return candidates;
}

/** The variables one kind of key is read from. */
export interface ApiKeyVariableNames {
  /** The platform's JSON dictionary of named keys. */
  readonly dictionary: string;
  /** The legacy variable, read only when the dictionary holds no key at all. */
  readonly legacy: string;
  /** The project's variable naming the dictionary entry that holds the key. */
  readonly entry: string;
}

/** For each kind of key, the variables it is read from. */
export const API_KEY_VARIABLES: Readonly<Record<ApiKeyKind, ApiKeyVariableNames>> = Object.freeze({
  publishable: Object.freeze({
    dictionary: 'SUPABASE_PUBLISHABLE_KEYS',
    legacy: 'SUPABASE_ANON_KEY',
    entry: 'FUNCTIONS_PUBLISHABLE_KEY_NAME'
  }),
  secret: Object.freeze({
    dictionary: 'SUPABASE_SECRET_KEYS',
    legacy: 'SUPABASE_SERVICE_ROLE_KEY',
    entry: 'FUNCTIONS_SECRET_KEY_NAME'
  })
});

/**
 * The entries of a key dictionary that hold a key: those whose value is a non-empty string.
 *
 * @param raw - The dictionary variable's value
 * @returns The dictionary's keys with their entry names, in their order
 */
function dictionaryKeys(raw: string | undefined): Array<[string, string]> {
  return dictionaryEntries(raw).filter((pair): pair is [string, string] => isKey(pair[1]));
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
