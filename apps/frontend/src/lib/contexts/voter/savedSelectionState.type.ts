import type { Id } from '@openvaa/core';
import type { Constituency, Election } from '@openvaa/data';

/** The ids the voter's address names, which are the ones the voter chose: implied ones are not in it. */
export interface SelectionIds {
  electionId: ReadonlyArray<Id>;
  constituencyId: ReadonlyArray<Id>;
}

/**
 * The elections and constituencies the voter had chosen when they last answered or had bookmarks, kept with the answers and bookmarks.
 */
export interface SavedSelection {
  readonly elections: Array<Election>;
  readonly constituencies: Array<Constituency>;
}

export interface SavedSelectionState {
  /** What is saved, or `undefined` when nothing is or the project no longer has all of it. */
  readonly current: SavedSelection | undefined;
  /** Save the ids, unless they are the ones already saved. */
  save: (ids: SelectionIds) => void;
}
