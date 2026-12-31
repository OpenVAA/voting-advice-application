import { parseParams } from '#lib/routes/index.ts';
import { browser } from '$app/env';
import { page } from '$app/state';
import { selectionCookie } from './selectionCookie';
import type { Id } from '@openvaa/core';

/** The ids of the elections and constituencies the voter has chosen. A step with nothing chosen is left out. */
export type ChosenIds = { electionId?: Array<Id>; constituencyId?: Array<Id> };

/**
 * The elections and constituencies the voter has chosen on this visit, kept in a session cookie and not in the address. The server reads the cookie, so it knows the selection when it draws a page.
 *
 * An address that still names them, as a link made earlier does, is read first, so such a link keeps working. The Voter App's view host then takes the ids into the cookie with `absorbAddress` and removes them from the address.
 */
export class ChosenSelection {
  #stored = $state.raw<ChosenIds>((page.data.voterSelection as ChosenIds | undefined) ?? {});
  #named = $derived.by<ChosenIds>(() => {
    const { electionId, constituencyId } = parseParams({ url: page.url });
    return { electionId: nonEmpty(electionId), constituencyId: nonEmpty(constituencyId) };
  });

  get electionId(): Array<Id> | undefined {
    return this.#named.electionId ?? this.#stored.electionId;
  }
  get constituencyId(): Array<Id> | undefined {
    return this.#named.constituencyId ?? this.#stored.constituencyId;
  }
  /** Whether the address names ids that are not yet taken into the cookie. */
  get inAddress(): boolean {
    return !!(this.#named.electionId || this.#named.constituencyId);
  }

  /** Choose. A member that is left out keeps its value, and `null` clears it. */
  choose = (ids: { [K in keyof ChosenIds]?: Array<Id> | null }): void => {
    const next = { ...this.#stored };
    for (const key of ['electionId', 'constituencyId'] as const)
      if (ids[key] !== undefined) next[key] = ids[key] ?? undefined;
    this.#store({ electionId: nonEmpty(next.electionId), constituencyId: nonEmpty(next.constituencyId) });
  };

  /** Take the ids the address names into the cookie. */
  absorbAddress = (): void => {
    if (this.inAddress) this.choose({ ...this.#named });
  };

  clear = (): void => this.#store({});

  #store(ids: ChosenIds): void {
    this.#stored = ids;
    if (browser) document.cookie = selectionCookie(ids);
  }
}

function nonEmpty(ids: Id | Array<Id> | undefined): Array<Id> | undefined {
  const list = ids == null ? [] : [ids].flat();
  return list.length ? list : undefined;
}
