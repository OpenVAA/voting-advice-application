import { VOTER_DATA } from './voterData';
import { localStorageState, sessionStorageState } from '../contexts/utils/persistedState.svelte';
import type { PersistedState, PersistedStateOptions } from '../contexts/utils/persistedState.svelte';
import type { StoredVoterDataName } from './voterData';

/**
 * Create the handle of an item that is kept in one place whatever the voter chooses, where {@link VOTER_DATA} says.
 * @param name - The item.
 * @param defaultValue - Its value when nothing is stored.
 * @param options - See {@link PersistedStateOptions}.
 */
export function storedVoterData<TValue>(
  name: StoredVoterDataName,
  defaultValue: TValue,
  options?: PersistedStateOptions
): PersistedState<TValue> {
  const { key, keptIn } = VOTER_DATA[name];
  return (keptIn === 'device' ? localStorageState : sessionStorageState)(key, defaultValue, options);
}
