/**
 * Hands the voter's kept selection down to the loads and the voter context, which on the server cannot read the cookie themselves.
 */

import { SELECTION_COOKIE } from '#lib/voterFlow/selectionCookie.ts';

export function load({ cookies }) {
  return { voterSelection: cookies.get(SELECTION_COOKIE) ?? null };
}
