/**
 * The cookie that carries the voter's chosen elections and constituencies to the server, so that the server draws the same view the browser will. It lasts for the browser session and holds ids only.
 */

import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ChosenIds } from './chosenSelection.svelte';

export const SELECTION_COOKIE = 'voter-selection';

/** Read a cookie's value. Anything but lists of ids is left out. */
export function parseSelectionCookie(value: string | undefined): ChosenIds {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const { electionId, constituencyId } = parsed as Record<string, unknown>;
    return { electionId: ids(electionId), constituencyId: ids(constituencyId) };
  } catch {
    return {};
  }
}

/** The `document.cookie` assignment that stores the selection, or removes the cookie when nothing is chosen. */
export function selectionCookie({ electionId, constituencyId }: ChosenIds): string {
  const chosen = electionId || constituencyId;
  const value = chosen ? encodeURIComponent(JSON.stringify({ electionId, constituencyId })) : '';
  return `${SELECTION_COOKIE}=${value}; Path=/; SameSite=Lax${chosen ? '' : '; Max-Age=0'}`;
}

function ids(value: unknown): Array<string> | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.filter((id): id is string => typeof id === 'string' && isCanonicalUuid(id));
  return list.length ? list : undefined;
}
