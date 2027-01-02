/**
 * The elections and constituencies the voter chose, kept for the visit in a cookie that the server reads too, so that no address carries them.
 *
 * An address that still names them, as a link made earlier does, is honoured: what it names is the selection, whatever the cookie holds.
 */

import qs from 'qs';
import { parseParams } from '#lib/routes/index.ts';
import type { Id } from '@openvaa/core';

/** What the loads that read the selection depend on, so that a new selection reruns them. */
export const SELECTION_DEPENDENCY = 'voter:selection';

/** The cookie's name. Listed in the voter data registry as `chosenSelection`. */
export const SELECTION_COOKIE = 'openvaa-voter-selection';

/** The chosen elections and constituencies. An empty list is a choice not made, or left to be implied. */
export type ChosenSelection = { readonly electionId: ReadonlyArray<Id>; readonly constituencyId: ReadonlyArray<Id> };

export const NO_SELECTION: ChosenSelection = Object.freeze({
  electionId: Object.freeze([]),
  constituencyId: Object.freeze([])
});

/** Whether a selection names anything. */
export function namesAny({ electionId, constituencyId }: ChosenSelection): boolean {
  return electionId.length > 0 || constituencyId.length > 0;
}

export function sameSelection(a: ChosenSelection, b: ChosenSelection): boolean {
  return JSON.stringify([a.electionId, a.constituencyId]) === JSON.stringify([b.electionId, b.constituencyId]);
}

/** The cookie's value for a selection. */
export function encodeSelection({ electionId, constituencyId }: ChosenSelection): string {
  return encodeURIComponent(JSON.stringify({ e: electionId, c: constituencyId }));
}

/** The selection a cookie's value holds. A value that is absent or not of this form holds none. */
export function decodeSelection(value: string | null | undefined): ChosenSelection {
  if (!value) return NO_SELECTION;
  try {
    const { e, c } = JSON.parse(decodeURIComponent(value)) as { e?: unknown; c?: unknown };
    return { electionId: idsOf(e), constituencyId: idsOf(c) };
  } catch {
    return NO_SELECTION;
  }
}

function idsOf(value: unknown): Array<Id> {
  return Array.isArray(value) ? value.filter((id): id is Id => typeof id === 'string' && id.length > 0) : [];
}

/** The selection an address names in its search. */
export function selectionOfAddress(url: { search: string }): ChosenSelection {
  const { electionId, constituencyId } = parseParams({ url });
  return { electionId: [electionId ?? []].flat(), constituencyId: [constituencyId ?? []].flat() };
}

/**
 * The selection in force: the address's when it names one, otherwise the kept one.
 * @param url - The address.
 * @param kept - The cookie's value, as the server handed it down or the browser holds it.
 */
export function selectionInForce(url: { search: string }, kept: string | null | undefined): ChosenSelection {
  const named = selectionOfAddress(url);
  return namesAny(named) ? named : decodeSelection(kept);
}

/** The cookie's value in the browser, or `undefined` where there is no document or no cookie. */
export function readSelectionCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const prefix = `${SELECTION_COOKIE}=`;
  return document.cookie
    .split('; ')
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

/**
 * Keeps a selection in the browser until it is closed. A selection that names nothing removes the cookie.
 * The cookie holds ids of the project's elections and constituencies and nothing of the voter's answers.
 */
export function writeSelectionCookie(selection: ChosenSelection): void {
  if (typeof document === 'undefined') return;
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = namesAny(selection)
    ? `${SELECTION_COOKIE}=${encodeSelection(selection)}; Path=/; SameSite=Lax${secure}`
    : `${SELECTION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

/**
 * The cookie's value for a load of the Voter App: the browser's own, or on the server what the Voter App's server load handed down.
 * @param handedDown - `voterSelection` of the parent data.
 */
export function keptSelectionOfLoad(handedDown: string | null | undefined): string | null | undefined {
  return typeof document === 'undefined' ? handedDown : readSelectionCookie();
}

/** The address without the selection it names, or `undefined` when it names none. */
export function addressWithoutSelection(url: Pick<URL, 'pathname' | 'search' | 'hash'>): string | undefined {
  if (!namesAny(selectionOfAddress(url))) return undefined;
  const search = new URLSearchParams(url.search);
  for (const key of [...search.keys()]) if (/^(?:electionId|constituencyId)(?:\[|$)/.test(key)) search.delete(key);
  const rest = search.toString();
  return `${url.pathname}${rest ? `?${rest}` : ''}${url.hash}`;
}

/**
 * For a load that leaves for another address with a selection: keeps the selection, and answers what the address must still carry. In the browser that is nothing. On the server a load cannot set a cookie, so the address names the selection once more and the browser keeps it on arrival.
 */
export function carrySelection(selection: ChosenSelection): { electionId?: Array<Id>; constituencyId?: Array<Id> } {
  if (typeof document !== 'undefined') {
    writeSelectionCookie(selection);
    return {};
  }
  const { electionId, constituencyId } = selection;
  return {
    ...(electionId.length && { electionId: [...electionId] }),
    ...(constituencyId.length && { constituencyId: [...constituencyId] })
  };
}

/**
 * The same address with a selection, for a load that settles a part of it: see {@link carrySelection}.
 */
export function addressCarrying(url: Pick<URL, 'pathname' | 'search'>, selection: ChosenSelection): string {
  const { pathname, search } = url;
  const clean = addressWithoutSelection({ pathname, search, hash: '' }) ?? `${pathname}${search}`;
  const names = qs.stringify(carrySelection(selection), { encodeValuesOnly: true });
  if (!names) return clean;
  return `${clean}${clean.includes('?') ? '&' : '?'}${names}`;
}
