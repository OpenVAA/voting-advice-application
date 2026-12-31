/* eslint-disable func-style -- SvelteKit hooks use typed const exports by convention */
import { deLocalizeUrl } from '#lib/paraglide/runtime.js';
import { hasAddressIds, readAddressIds, withLongIds } from '#lib/routes/addressIds.ts';
import type { Reroute } from '@sveltejs/kit/hooks';

export const reroute: Reroute = async ({ url, fetch }) => {
  const { pathname } = deLocalizeUrl(url);
  if (!hasAddressIds(pathname)) return pathname;
  await readAddressIds(fetch);
  return withLongIds(pathname);
};
