/**
 * The queries of the Admin App's lists as the address bar carries them, each declared key by key, so a list view can be bookmarked, shared and reloaded.
 *
 * An address is any text at all, so every key drops a value it does not know, and a parameter given more than once, to its default: every address parses to a query the server accepts.
 */

import { joinValues, splitValues } from '#lib/admin/components/filterBar/filterFields.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { listHref, pageParam, searchParam } from './urlList';

/**
 * Declare a list's query.
 * @param spec - The keys by parameter name, in the order an address lists them.
 * @returns The functions that read and write the query.
 */
export function defineListQuery<TSpec extends ListSpec>(spec: TSpec): ListQuery<TSpec> {
  function parse(params: URLSearchParams): ListQueryOf<TSpec> {
    const query: Record<string, unknown> = {};
    for (const [name, key] of Object.entries(spec)) {
      const given = params.getAll(name);
      const value = (given.length === 1 ? key.parse(given[0]) : undefined) ?? key.default;
      if (value !== undefined) query[name] = value;
    }
    return query as ListQueryOf<TSpec>;
  }

  function toParams(query: WritableQuery<TSpec>): URLSearchParams {
    const params = new URLSearchParams();
    for (const [name, key] of Object.entries(spec)) {
      const value = query[name];
      if (value === undefined || value === null || value === key.default) continue;
      const text = key.format(value);
      if (text) params.set(name, text);
    }
    return params;
  }

  function serialize(query: WritableQuery<TSpec>): string {
    return `?${toParams(query)}`;
  }

  return { parse, toParams, serialize, href: (pathname, query) => listHref(pathname, serialize(query)) };
}

/**
 * A list's query, as `defineListQuery` makes it.
 */
export interface ListQuery<TSpec extends ListSpec> {
  /**
   * Read the query from the address bar.
   * @param params - The URL's search parameters.
   * @returns The query, without the keys that are not set and have no default.
   */
  parse: (params: URLSearchParams) => ListQueryOf<TSpec>;
  /**
   * Write the query as URL parameters, leaving out every key at its default. `parse` reads them back to the same query.
   * @param query - The query.
   * @returns The parameters, empty when every key is at its default.
   */
  toParams: (query: WritableQuery<TSpec>) => URLSearchParams;
  /**
   * Write the query as the search part of a URL.
   * @param query - The query.
   * @returns The search part with its leading `?`, which is `?` alone when every key is at its default.
   */
  serialize: (query: WritableQuery<TSpec>) => string;
  /**
   * The address of the list for a query.
   * @param pathname - The list's path.
   * @param query - The query.
   * @returns The path alone when every key is at its default, else the path with the search part.
   */
  href: (pathname: string, query: WritableQuery<TSpec>) => string;
}

/** The query a declaration parses to: a key with a default is always there, any other only when it is set. */
export type ListQueryOf<TSpec extends ListSpec> = {
  [K in RequiredKey<TSpec>]: ValueOf<TSpec[K]>;
} & {
  [K in Exclude<keyof TSpec, RequiredKey<TSpec>>]?: ValueOf<TSpec[K]>;
};

/** A query to write; null stands for an unset key as well. */
type WritableQuery<TSpec extends ListSpec> = { [K in keyof TSpec]?: ValueOf<TSpec[K]> | null };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a declaration mixes keys of every value type, in which `ListKey` is invariant.
type ListSpec = Record<string, ListKey<any, any>>;

/**
 * One key of a list's query: how its URL parameter is read and written.
 */
export interface ListKey<TValue, TDefault extends TValue | undefined = undefined> {
  /** The value of a query that does not carry the key; undefined when the key is then absent. */
  default: TDefault;
  /** Read the parameter; undefined for a value the key does not know. */
  parse: (value: string) => TValue | undefined;
  /** Write the value as the parameter. */
  format: (value: TValue) => string;
}

type ValueOf<TKey> = TKey extends ListKey<infer TValue, infer _TDefault> ? TValue : never;

/** The keys with a default, which every parsed query has. */
type RequiredKey<TSpec extends ListSpec> = {
  [K in keyof TSpec]: undefined extends TSpec[K]['default'] ? never : K;
}[keyof TSpec];

/**
 * A key of a fixed set of values.
 * @param values - The values.
 * @param defaultValue - The value of a query that does not carry the key; without it the key is then absent.
 * @returns The key.
 */
export function choiceKey<TValue extends string>(values: ReadonlyArray<TValue>): ListKey<TValue>;
export function choiceKey<TValue extends string>(
  values: ReadonlyArray<TValue>,
  defaultValue: NoInfer<TValue>
): ListKey<TValue, TValue>;
export function choiceKey<TValue extends string>(
  values: ReadonlyArray<TValue>,
  defaultValue?: TValue
): ListKey<TValue, TValue | undefined> {
  return {
    default: defaultValue,
    parse: (value) => values.find((candidate) => candidate === value),
    format: (value) => value
  };
}

/**
 * A key that is true, false or not set, written `yes` and `no`.
 * @returns The key.
 */
export function flagKey(): ListKey<boolean> {
  return {
    default: undefined,
    parse: (value) => (value === 'yes' ? true : value === 'no' ? false : undefined),
    format: (value) => (value ? 'yes' : 'no')
  };
}

/**
 * A key of a row's id, a uuid read in lower case.
 * @returns The key.
 */
export function uuidKey(): ListKey<string> {
  return {
    default: undefined,
    parse(value) {
      const lowered = value.toLowerCase();
      return isCanonicalUuid(lowered) ? lowered : undefined;
    },
    format: (value) => value
  };
}

/**
 * A key that holds several values of another key, written with commas between; not set when none is known.
 * @param key - The key of one value.
 * @returns The key.
 */
export function severalKey<TValue>(key: ListKey<TValue>): ListKey<Array<TValue>> {
  return {
    default: undefined,
    parse(text) {
      const values = new Set(splitValues(text).map((value) => key.parse(value)));
      values.delete(undefined);
      return values.size ? [...(values as Set<TValue>)] : undefined;
    },
    format: (values) => joinValues(values.map((value) => key.format(value)))
  };
}

/**
 * A key of a search text, trimmed and cut to the length the server accepts; a blank one is not set.
 * @returns The key.
 */
export function searchKey(): ListKey<string> {
  return { default: undefined, parse: searchParam, format: (value) => value };
}

/**
 * A key of the order of a list, written as the column alone, or after a `-` when descending; not set for the list's own order.
 * @param columns - The columns the list can be sorted by.
 * @returns The key.
 */
export function sortKey<TColumn extends string>(columns: ReadonlyArray<TColumn>): ListKey<ListSort<TColumn>> {
  return {
    default: undefined,
    parse(value) {
      const descending = value.startsWith('-');
      const column = columns.find((candidate) => candidate === (descending ? value.slice(1) : value));
      return column && { column, direction: descending ? 'descending' : 'ascending' };
    },
    format: ({ column, direction }) => (direction === 'descending' ? `-${column}` : column)
  };
}

/** The order of a list: the column it is sorted by, and the direction. */
export type ListSort<TColumn extends string = string> = { column: TColumn; direction: 'ascending' | 'descending' };

/**
 * A key of a page number, from 1 up to the highest the server reads.
 * @returns The key.
 */
export function pageKey(): ListKey<number, number> {
  return { default: 1, parse: pageParam, format: String };
}
