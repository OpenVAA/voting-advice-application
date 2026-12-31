/**
 * Short ids in addresses. An address is written with a row's short id and read back to the row's id before the route is matched, so route params always hold ids and only the address bar and links hold short ids.
 *
 * Without a project's short ids, addresses are written and read with ids as they are.
 */

import { env } from '#lib/utils/publicEnv.ts';
import { isShortId, normalizeShortId } from '#lib/utils/shortId.ts';
import { browser } from '$app/env';

/** How long a server keeps a project's short ids before reading them again. A browser keeps them for the visit. */
const KEEP_MS = 60_000;

/** The route params that hold a row's id in the Voter App. */
const ID_PARAMS: ReadonlySet<string> = new Set(['categoryId', 'electionTab', 'id', 'questionId']);

/** The apps whose addresses carry no short ids. */
const OTHER_APPS = /^\/(admin|api|auth|contestant)(\/|$)/;

let ids: { toShort: Map<string, string>; toLong: Map<string, string>; until: number } | undefined;
let reading: Promise<void> | undefined;

/** Read the project's short ids unless they are at hand. A failed read leaves addresses with ids. */
export function readAddressIds(fetch: typeof globalThis.fetch): Promise<void> | void {
  if (ids && (browser || ids.until > Date.now())) return;
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, PUBLIC_PROJECT_ID: project } = env;
  if (!url || !key || !project) return;
  reading ??= fetch(`${url}/rest/v1/rpc/short_ids`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_project: project })
  })
    .then((response) => (response.ok ? response.json() : []))
    .catch(() => [])
    .then((rows: Array<{ id: string; short_id: string }>) => {
      ids = {
        toShort: new Map(rows.map((row) => [row.id, row.short_id])),
        toLong: new Map(rows.map((row) => [row.short_id, row.id])),
        until: Date.now() + KEEP_MS
      };
      reading = undefined;
    });
  return reading;
}

/** Whether a path belongs to an app whose addresses carry short ids. */
export function hasAddressIds(pathname: string): boolean {
  return !OTHER_APPS.test(pathname);
}

/**
 * A path with each short id replaced by the id it stands for. A short id may be typed in upper case or with a lookalike character. A segment that names no row stays as typed, and the view it reaches says that nothing was found.
 */
export function withLongIds(pathname: string): string {
  const known = ids?.toLong;
  if (!known?.size) return pathname;
  return pathname
    .split('/')
    .map((segment) => (isShortId(segment) && known.get(normalizeShortId(segment))) || segment)
    .join('/');
}

/** Route params with each row's id replaced by its short id, when the row has one. */
export function withShortIds<TParams extends Record<string, unknown>>(params: TParams): TParams {
  const known = ids?.toShort;
  if (!known?.size) return params;
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      ID_PARAMS.has(key) && typeof value === 'string' ? (known.get(value) ?? value) : value
    ])
  ) as TParams;
}
