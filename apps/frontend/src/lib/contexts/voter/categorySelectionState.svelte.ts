import type { Id } from '@openvaa/core';
import type { PersistedState } from '../utils/persistedState.svelte';
import type { CategorySelectionState } from './categorySelectionState.type';

/** The storage key of the categories the voter has deselected. */
export const DESELECTED_CATEGORIES_KEY = 'VoterContext-deselectedCategories';

type CategorySelectionStateDeps = {
  /** A getter for the ids of the categories that apply to the voter's elections and constituencies. */
  applicable: () => ReadonlyArray<Id>;
  /** A getter for whether the project lets the voter choose the categories. */
  isEnabled: () => boolean;
  /** Where the ids of the deselected categories are kept. */
  store: PersistedState<ReadonlyArray<Id>>;
};

/**
 * Create a reactive object for the voter's choice of question categories. See `CategorySelectionState`.
 */
export function categorySelectionState(deps: CategorySelectionStateDeps): CategorySelectionState {
  return new CategorySelectionStateImpl(deps);
}

/**
 * A Svelte 5 class implementation of `CategorySelectionState`. It stores the deselected categories, so that one the voter has not seen before is selected. What is stored stays while the choice is off, but is not read.
 */
class CategorySelectionStateImpl implements CategorySelectionState {
  #deps: CategorySelectionStateDeps;

  constructor(deps: CategorySelectionStateDeps) {
    this.#deps = deps;
  }

  #deselected = $derived.by((): ReadonlyArray<Id> => {
    const stored: unknown = this.#deps.store.current;
    return this.#deps.isEnabled() && Array.isArray(stored) ? stored : [];
  });

  #selected = $derived.by(() => this.#deps.applicable().filter((id) => !this.#deselected.includes(id)));

  get selected(): Array<Id> {
    return this.#selected;
  }

  select = (ids: ReadonlyArray<Id>): void => {
    if (!this.#deps.isEnabled()) return;
    const applicable = this.#deps.applicable();
    this.#deps.store.set(
      Object.freeze([
        ...this.#deselected.filter((id) => !applicable.includes(id)),
        ...applicable.filter((id) => !ids.includes(id))
      ])
    );
  };
}
