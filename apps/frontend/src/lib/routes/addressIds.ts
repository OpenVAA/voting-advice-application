/**
 * Short ids in the Voter App's addresses. An address is written with a row's short id and read back to the row's id before the route is matched, so route params always hold ids and only links and the address bar hold short ids.
 *
 * A short id is known once its row has been read: the data adapter calls {@link noteShortId} for each row it maps. A row that is not known is written with its id, which an address may always hold. A short id in an address that is not known, as on arrival by a shared link, is asked from the server at {@link ADDRESS_IDS_PATH}.
 *
 * On a server one process serves many projects at once, so what is known belongs to the request: see {@link overwriteServerAddressIdsStorage}. A browser tab serves one project and keeps what it has read.
 */

import { isShortId, normalizeShortId } from '#lib/utils/shortId.ts';
import { VOTER } from './route';
import type { Id } from '@openvaa/core';

/** The endpoint that answers the ids of short ids, each given as an `id` search param. */
export const ADDRESS_IDS_PATH = '/api/address-ids';

/** The most short ids one address is read with. No route of the Voter App holds more. */
export const MAX_ADDRESS_IDS = 10;

/** The params of a Voter App address that hold a row's id. */
const ID_PARAMS: ReadonlySet<string> = new Set(['categoryId', 'electionTab', 'id', 'nominationId', 'questionId']);

/** The route roots whose addresses carry no short ids. */
const OTHER_APPS = /^\/(?:admin|api|auth|contestant)(?:\/|$)/;

/** The short ids known in one request, or in a browser tab. */
export class AddressIds {
  readonly #shortIds = new Map<Id, string>();
  readonly #ids = new Map<string, Id>();

  note(id: Id, shortId: string): void {
    this.#shortIds.set(id, shortId);
    this.#ids.set(shortId, id);
  }
  shortIdOf(id: Id): string | undefined {
    return this.#shortIds.get(id);
  }
  idOf(shortId: string): Id | undefined {
    return this.#ids.get(shortId);
  }
}

/** The part of Node's `AsyncLocalStorage` the server's storage uses. */
type AddressIdsStorage = { getStore(): AddressIds | undefined };

let serverStorage: AddressIdsStorage | undefined;

/** What is known in a runtime without a server storage. */
const moduleIds = new AddressIds();

/**
 * Install the server's request-scoped storage. Called once by the server module that owns it.
 * @param storage - The storage, or `undefined` to fall back to the module's own.
 */
export function overwriteServerAddressIdsStorage(storage: AddressIdsStorage | undefined): void {
  serverStorage = storage;
}

function known(): AddressIds | undefined {
  return serverStorage ? serverStorage.getStore() : moduleIds;
}

/** Remember the short id of a row that was read. Values that are not both texts are left out. */
export function noteShortId(id: unknown, shortId: unknown): void {
  if (typeof id === 'string' && typeof shortId === 'string' && shortId) known()?.note(id, shortId);
}

/**
 * Params of a Voter App address with each row's id replaced by its short id, when that is known.
 * @param routeId - The route the params are for. Params of another app's route are left as they are.
 */
export function withShortIds<TParams extends Record<string, unknown>>(routeId: string, params: TParams): TParams {
  if (routeId !== VOTER && !routeId.startsWith(`${VOTER}/`)) return params;
  const ids = known();
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      ID_PARAMS.has(key) && typeof value === 'string' ? (ids?.shortIdOf(value) ?? value) : value
    ])
  ) as TParams;
}

/**
 * The id a search param of an address holds, written as an id or as a short id. Route params need no reading: they hold ids.
 * @returns The id, or the value as it is when it names no row that has been read.
 */
export function idOfAddress(value: string): Id {
  return known()?.idOf(normalizeShortId(value)) ?? value;
}

/**
 * A path with each short id replaced by the id it stands for, for matching its route. A short id may be typed in capitals or with a lookalike character. A segment that names no row the caller may read stays as typed, and the view it reaches says that nothing was found.
 * @param pathname - The path, without a locale prefix.
 * @param fetch - The `fetch` of the `reroute` hook.
 */
export function pathWithIds(pathname: string, fetch: typeof globalThis.fetch): string | Promise<string> {
  if (OTHER_APPS.test(pathname)) return pathname;
  const segments = pathname.split('/');
  const named = [...new Set(segments.filter(isShortId).map(normalizeShortId))].slice(0, MAX_ADDRESS_IDS);
  if (!named.length) return pathname;

  const ids = new Map(named.map((shortId) => [shortId, known()?.idOf(shortId)]));
  function written(): string {
    return segments.map((segment) => (isShortId(segment) && ids.get(normalizeShortId(segment))) || segment).join('/');
  }

  const unknown = named.filter((shortId) => !ids.get(shortId));
  if (!unknown.length) return written();
  return askIds(unknown, fetch).then((answers) => {
    for (const [shortId, id] of Object.entries(answers)) {
      ids.set(shortId, id);
      noteShortId(id, shortId);
    }
    return written();
  });
}

/** The ids the server answers for short ids; none when it cannot be asked, so that the address leads to a view that says so rather than to a failed page. */
async function askIds(shortIds: Array<string>, fetch: typeof globalThis.fetch): Promise<Record<string, Id>> {
  const search = new URLSearchParams(shortIds.map((id) => ['id', id]));
  try {
    const response = await fetch(`${ADDRESS_IDS_PATH}?${search}`);
    return response.ok ? ((await response.json()) as Record<string, Id>) : {};
  } catch {
    return {};
  }
}
