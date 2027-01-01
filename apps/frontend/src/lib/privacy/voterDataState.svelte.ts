import { storedVoterData } from './storedVoterData';
import { VOTER_DATA } from './voterData';
import type { PersistedState } from '../contexts/utils/persistedState.svelte';
import type { answerSavingState } from './answerSavingState.svelte';
import type { ClearableVoterDataName, StoredVoterDataName, VoterDataItem } from './voterData';

/**
 * Create the state that holds the voter's data that the voter can clear, kept and cleared as {@link VOTER_DATA} says.
 * @param saving - Where the data is kept whose place the voter chooses.
 */
export function voterDataState(
  saving: Pick<ReturnType<typeof answerSavingState>, 'persisted' | 'clear'>
): VoterDataState {
  const items = new Map<ClearableVoterDataName, { clear: () => void }>();

  return {
    handle<TValue>(name: ClearableVoterDataName, defaultValue: TValue): PersistedState<TValue> {
      const handle = createHandle(name, defaultValue);
      items.set(name, handle);
      return handle;
    },

    add(name, clear) {
      items.set(name, { clear });
    },

    clear({ keepBookmarks }) {
      const kept = new Array<object>();
      for (const [name, item] of items) {
        const { keptIn, clearedWith } = VOTER_DATA[name];
        if (keepBookmarks && clearedWith === 'bookmarks') kept.push(item);
        else if (keptIn !== 'chosen') item.clear();
      }
      saving.clear(kept);
    }
  };

  function createHandle<TValue>(name: ClearableVoterDataName, defaultValue: TValue): PersistedState<TValue> {
    if (isStored(name)) return storedVoterData(name, defaultValue, { persistDefault: false });
    const item = VOTER_DATA[name];
    return item.keptIn === 'page' ? pageState(defaultValue) : saving.persisted(item.key, defaultValue);
  }
}

function isStored(name: ClearableVoterDataName): name is ClearableVoterDataName & StoredVoterDataName {
  const { keptIn } = VOTER_DATA[name] as VoterDataItem;
  return keptIn === 'tab' || keptIn === 'device';
}

/** The voter's data that the voter can clear. */
export interface VoterDataState {
  /**
   * Create the handle of an item. Create each item's only once.
   * @param name - The item in {@link VOTER_DATA}.
   * @param defaultValue - Its value when nothing is kept, and after it is cleared.
   */
  handle: <TValue>(name: ClearableVoterDataName, defaultValue: TValue) => PersistedState<TValue>;
  /**
   * Add an item in {@link VOTER_DATA} that other code keeps in memory, to be cleared with the rest.
   * @param clear - Clears the item.
   */
  add: (name: ClearableVoterDataName, clear: () => void) => void;
  /**
   * Clear the data.
   * @param options.keepBookmarks - Whether what is cleared with the bookmarks stays.
   */
  clear: (options: { keepBookmarks: boolean }) => void;
}

/** A handle that keeps its value in memory. */
function pageState<TValue>(defaultValue: TValue): PersistedState<TValue> {
  let value = $state.raw(defaultValue);
  return {
    get current() {
      return value;
    },
    set: (v) => {
      value = v;
    },
    update: (fn) => {
      value = fn(value);
    },
    clear: () => {
      value = defaultValue;
    }
  };
}
