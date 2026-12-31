import type { Id } from '@openvaa/core';
import type { DataRoot } from '@openvaa/data';
import type { PersistedState } from '../utils/persistedState.svelte';
import type { SavedSelection, SavedSelectionState, SelectionIds } from './savedSelectionState.type';

/** The storage key of the elections and constituencies the voter has chosen. */
export const SAVED_SELECTION_KEY = 'VoterContext-selection';

type SavedSelectionStateDeps = {
  /** A getter for the data root the ids are looked up in. */
  dataRoot: () => Pick<DataRoot, 'elections' | 'constituencies'>;
  /** Where the ids are kept. */
  store: PersistedState<SelectionIds | null>;
};

/**
 * Create a reactive object for the elections and constituencies kept with the voter's answers and bookmarks. See `SavedSelectionState`.
 */
export function savedSelectionState(deps: SavedSelectionStateDeps): SavedSelectionState {
  return new SavedSelectionStateImpl(deps);
}

class SavedSelectionStateImpl implements SavedSelectionState {
  #deps: SavedSelectionStateDeps;

  constructor(deps: SavedSelectionStateDeps) {
    this.#deps = deps;
  }

  #current = $derived.by((): SavedSelection | undefined => {
    const stored: Partial<Record<keyof SelectionIds, unknown>> | null = this.#deps.store.current;
    const { elections, constituencies } = this.#deps.dataRoot();
    const selection = {
      elections: findAll(elections, stored?.electionId),
      constituencies: findAll(constituencies, stored?.constituencyId)
    };
    if (!selection.elections || !selection.constituencies) return undefined;
    if (!selection.elections.length && !selection.constituencies.length) return undefined;
    return selection as SavedSelection;
  });

  get current(): SavedSelection | undefined {
    return this.#current;
  }

  save = ({ electionId, constituencyId }: SelectionIds): void => {
    const ids = { electionId: [...electionId], constituencyId: [...constituencyId] };
    if (JSON.stringify(ids) !== JSON.stringify(this.#deps.store.current)) this.#deps.store.set(ids);
  };
}

/** The items with the ids, or `undefined` when `ids` is no list or an item is missing. */
function findAll<TItem extends { id: Id }>(items: ReadonlyArray<TItem>, ids: unknown): Array<TItem> | undefined {
  if (!Array.isArray(ids)) return undefined;
  const found = items.filter((item) => ids.includes(item.id));
  return found.length === new Set(ids).size ? found : undefined;
}
