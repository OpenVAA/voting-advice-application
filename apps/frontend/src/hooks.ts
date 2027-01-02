/* eslint-disable func-style -- SvelteKit hooks use typed const exports by convention */
import { deLocalizeUrl } from '#lib/paraglide/runtime.js';
import { pathWithIds } from '#lib/routes/addressIds.ts';
import type { Reroute } from '@sveltejs/kit/hooks';

/** The path a route is matched with: without its locale prefix, and with a row's id in the place of each short id. */
export const reroute: Reroute = ({ url, fetch }) => pathWithIds(deLocalizeUrl(url).pathname, fetch);
