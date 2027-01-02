/**
 * `voterDataState` against the real storages: that each item in `VOTER_DATA` is kept where it says, and that clearing removes every item except those it says stay.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerSavingState } from './answerSavingState.svelte';
import { storedVoterData } from './storedVoterData';
import { VOTER_DATA } from './voterData';
import { voterDataState } from './voterDataState.svelte';
import type { ClearableVoterDataName, StoredVoterDataName, VoterDataItem } from './voterData';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

const items = Object.entries<VoterDataItem>(VOTER_DATA);
const clearable = items.filter(([, { clearedWith }]) => clearedWith !== 'never') as Array<
  [ClearableVoterDataName, VoterDataItem]
>;

function setup(saveByDefault = false) {
  const saving = answerSavingState({
    settings: () => ({ prompt: 'beforeQuestions', saveByDefault, expireFrom: 'lastChange', expireAfterDays: 0 }),
    electionDates: () => [],
    isClosed: () => false,
    track: vi.fn()
  });
  const data = voterDataState(saving);
  const handles = clearable.map(([name, item]) => ({ name, item, handle: data.handle(name, 'default') }));
  for (const { handle } of handles) handle.set('value');
  return { data, handles };
}

describe('voterDataState', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it.each([false, true])('keeps each item where the registry says, saved to the device: %s', (saveByDefault) => {
    setup(saveByDefault);
    for (const [, item] of clearable) {
      if (item.keptIn === 'page' || item.keptIn === 'visitCookie') continue;
      const isOnDevice = item.keptIn === 'chosen' && saveByDefault;
      expect(localStorage.getItem(item.key) !== null, item.key).toBe(isOnDevice);
      expect(sessionStorage.getItem(item.key) !== null, item.key).toBe(!isOnDevice);
    }
  });

  it('clears every item and leaves no key of theirs', () => {
    const { data, handles } = setup();
    data.clear({ keepBookmarks: false });
    for (const { name, handle } of handles) expect(handle.current, name).toBe('default');
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it('keeps what is cleared with the bookmarks when they are kept', () => {
    const { data, handles } = setup();
    data.clear({ keepBookmarks: true });
    for (const { name, item, handle } of handles)
      expect(handle.current, name).toBe(item.clearedWith === 'bookmarks' ? 'value' : 'default');
  });

  it('clears an item that other code keeps', () => {
    const { data } = setup();
    const clear = vi.fn();
    data.add('resultFilters', clear);
    data.clear({ keepBookmarks: true });
    expect(clear).toHaveBeenCalledOnce();
  });

  it('keeps the items whose place is fixed there', () => {
    for (const [name, item] of items) {
      if (item.keptIn !== 'device' && item.keptIn !== 'tab') continue;
      storedVoterData(name as StoredVoterDataName, '').set('value');
      expect(localStorage.getItem(item.key) !== null, name).toBe(item.keptIn === 'device');
      expect(sessionStorage.getItem(item.key) !== null, name).toBe(item.keptIn === 'tab');
    }
  });

  it('has a storage key of its own for each item', () => {
    const keys = items.flatMap(([, item]) => (item.keptIn === 'page' ? [] : [item.key]));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
