import { error, json } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { MAX_ADDRESS_IDS } from '#lib/routes/addressIds.ts';
import { isShortId, normalizeShortId } from '#lib/utils/shortId.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The ids of the rows that short ids of an address name, each given as an `id` search param. The `reroute` hook asks for the ones its runtime has not read.
 *
 * The request's session decides which rows are read, so a short id of a hidden row is left out like one that names no row.
 *
 * @returns An object of each short id and its id; 400 when more are asked than an address holds.
 */
export async function GET({ fetch, locals, url }: RequestEvent): Promise<Response> {
  const asked = url.searchParams.getAll('id');
  if (asked.length > MAX_ADDRESS_IDS) error(400);
  const shortIds = asked.filter(isShortId).map(normalizeShortId);
  const ids = shortIds.length ? await createDataProvider({ fetch, locals }).getIdsOfShortIds(shortIds) : {};
  return json(ids, { headers: { 'cache-control': 'private, no-store' } });
}
