/**
 * `answerSavingState` against the real storages: where data is kept by default and by choice, that a choice moves it and leaves nothing behind, that data already on the device is found, that old data expires, by the recorded time while the project is closed, that another tab's removal is followed, that another tab's choice to save leaves this tab's own data in use, and that clearing removes every key but those of a choice the voter has made.
 */

import { staticSettings } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerSavingState } from './answerSavingState.svelte';
import type { DynamicSettings } from '@openvaa/app-shared';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

const KEY = 'VoterContext-test';
const OTHER_KEY = 'VoterContext-other';
const DAY_MS = 24 * 60 * 60 * 1000;
type Data = Record<string, number>;

function setup(
  settings: Partial<DynamicSettings['answerSaving']> = {},
  electionDates: Array<string> = [],
  isClosed = false
) {
  const track = vi.fn();
  const saving = answerSavingState({
    settings: () => ({
      prompt: 'beforeQuestions',
      saveByDefault: false,
      expireFrom: 'lastChange',
      expireAfterDays: 0,
      ...settings
    }),
    electionDates: () => electionDates,
    isClosed: () => isClosed,
    track
  });
  return { saving, track, data: saving.persisted<Data>(KEY, {}) };
}

describe('answerSavingState', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  it.each([
    [true, 1, 0],
    [false, 0, 1]
  ])('with saveByDefault %s, keeps data in the matching storage alone', (saveByDefault, device, session) => {
    const { data } = setup({ saveByDefault });
    data.set({ a: 1 });
    expect(localStorage.getItem(KEY) ? 1 : 0).toBe(device);
    expect(sessionStorage.getItem(KEY) ? 1 : 0).toBe(session);
  });

  it('moves the data with the choice and leaves nothing but the choice on the device', () => {
    const { saving, data } = setup({ saveByDefault: true });
    data.set({ a: 1 });
    saving.choose('session', 'beforeQuestions');
    expect(Object.keys(localStorage)).toEqual(['VoterContext-answerSaving']);
    expect(data.current).toEqual({ a: 1 });
    saving.choose('device', 'beforeQuestions');
    expect(sessionStorage.length).toBe(0);
    expect(setup().data.current).toEqual({ a: 1 });
    expect(setup().saving.choice).toBe('device');
  });

  it('remembers the choice not to save in a tab opened later, also once that holds answers', () => {
    setup().saving.choose('session', 'beforeQuestions');
    sessionStorage.clear();
    const { saving, data } = setup({ saveByDefault: true });
    expect(saving.choice).toBe('session');
    data.set({ a: 1 });
    expect(saving.choice).toBe('session');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(data.current).toEqual({ a: 1 });
  });

  it('finds a list on the device as it does an object, and moves it', () => {
    const list = setup({ saveByDefault: true }).saving.persisted<Array<string>>(OTHER_KEY, []);
    list.set(['a']);
    const { saving } = setup();
    const found = saving.persisted<Array<string>>(OTHER_KEY, []);
    expect(found.current).toEqual(['a']);
    saving.choose('session', 'menu');
    expect(localStorage.getItem(OTHER_KEY)).toBeNull();
    expect(found.current).toEqual(['a']);
  });

  it('records each choice as an analytics event', () => {
    const { saving, track } = setup();
    saving.choose('session', 'beforeQuestions');
    expect(track.mock.calls).toEqual([['answerSaving_chosen', { choice: 'session', from: 'beforeQuestions' }]]);
  });

  it('keeps data found on the device there until the voter chooses', () => {
    setup({ saveByDefault: true }).data.set({ a: 1 });
    const { saving, data } = setup({ saveByDefault: false });
    expect(saving.choice).toBeUndefined();
    expect(data.current).toEqual({ a: 1 });
  });

  it('removes data and the choice once they are older than the limit, counted from the last change', () => {
    const first = setup();
    first.saving.choose('device', 'beforeQuestions');
    vi.advanceTimersByTime(20 * DAY_MS);
    first.data.set({ a: 1 });
    vi.advanceTimersByTime(20 * DAY_MS);
    expect(setup({ expireAfterDays: 30 }).data.current).toEqual({ a: 1 });
    vi.advanceTimersByTime(10 * DAY_MS);
    const { saving, data } = setup({ expireAfterDays: 30 });
    expect(data.current).toEqual({});
    expect(saving.choice).toBeUndefined();
  });

  it('removes data and the choice so many days after the last election', () => {
    vi.setSystemTime(new Date(2027, 2, 1));
    const settings = { expireFrom: 'lastElection', expireAfterDays: 7 } as const;
    const dates = ['2027-04-18'];
    const first = setup(settings, dates);
    first.saving.choose('device', 'beforeQuestions');
    first.data.set({ a: 1 });
    expect(first.saving.expiry).toEqual({ type: 'onDate', date: new Date(2027, 3, 25) });
    vi.setSystemTime(new Date(2027, 3, 24, 23));
    expect(setup(settings, dates).data.current).toEqual({ a: 1 });
    vi.setSystemTime(new Date(2027, 3, 25));
    const { saving, data } = setup(settings, dates);
    expect(data.current).toEqual({});
    expect(saving.choice).toBeUndefined();
  });

  it('keeps data of any age when the limit is 0', () => {
    const { saving, data } = setup();
    saving.choose('device', 'beforeQuestions');
    data.set({ a: 1 });
    vi.advanceTimersByTime(1000 * DAY_MS);
    expect(setup({ expireAfterDays: 0 }).data.current).toEqual({ a: 1 });
  });

  it('removes each of two items once they are older than the limit', () => {
    function setupTwo() {
      const { saving, data } = setup({ expireAfterDays: 30 });
      return { saving, items: [data, saving.persisted<Data>(OTHER_KEY, {})] };
    }
    const first = setupTwo();
    first.saving.choose('device', 'beforeQuestions');
    for (const item of first.items) item.set({ a: 1 });
    vi.advanceTimersByTime(30 * DAY_MS);
    expect(setupTwo().items.map((item) => item.current)).toEqual([{}, {}]);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(OTHER_KEY)).toBeNull();
  });

  describe('while the project is closed, when its own settings and elections are unknown', () => {
    function setupClosed() {
      return setup({ expireFrom: 'lastElection', expireAfterDays: 7 }, [], true);
    }

    it.each([
      ['a later election', { expireFrom: 'lastElection', expireAfterDays: 7 }, ['2028-04-18']],
      ['no limit', { expireAfterDays: 0 }, []]
    ] as const)('keeps data saved under %s', (_, settings, dates) => {
      vi.setSystemTime(new Date(2027, 2, 1));
      const { saving, data } = setup(settings, [...dates]);
      saving.choose('device', 'beforeQuestions');
      data.set({ a: 1 });
      vi.advanceTimersByTime(100 * DAY_MS);
      expect(setupClosed().data.current).toEqual({ a: 1 });
    });

    it('removes data whose recorded time has passed', () => {
      const { saving, data } = setup({ expireAfterDays: 14 });
      saving.choose('device', 'beforeQuestions');
      data.set({ a: 1 });
      vi.advanceTimersByTime(14 * DAY_MS);
      expect(setupClosed().data.current).toEqual({});
    });

    it('records no time for data that has none', () => {
      localStorage.setItem(KEY, JSON.stringify({ version: staticSettings.appVersion.version, data: { a: 1 } }));
      setupClosed();
      expect(Object.keys(localStorage)).toEqual([KEY]);
    });
  });

  it('stops saving to the device once another tab has removed what it held', () => {
    setup({ saveByDefault: true }).data.set({ a: 1 });
    const { saving, data } = setup();
    expect(saving.savesToDevice).toBe(true);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: null, storageArea: localStorage }));
    data.set({ b: 1 });
    expect(localStorage.length).toBe(0);
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ b: 1 });
  });

  it("keeps its own data in use when another tab chooses to save, and leaves that tab's data alone", () => {
    const other = setup();
    other.saving.choose('device', 'beforeQuestions');
    other.data.set({ a: 1 });
    const saved = { ...localStorage };
    localStorage.clear();

    const tab = setup();
    tab.data.set({ b: 1 });
    for (const [key, newValue] of Object.entries(saved)) {
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }));
    }
    for (const { saving, data } of [tab, setup()]) {
      expect(saving.choice).toBeUndefined();
      expect(data.current).toEqual({ b: 1 });
    }
    tab.saving.choose('session', 'menu');
    expect(tab.data.current).toEqual({ b: 1 });
    expect({ ...localStorage }).toEqual(saved);
  });

  it('clear leaves the kept data where the choice says, and the choice', () => {
    const { saving, data } = setup();
    const kept = saving.persisted<Array<number>>('kept', []);
    saving.choose('device', 'beforeQuestions');
    data.set({ a: 1 });
    kept.set([1]);
    saving.clear([kept]);
    expect(data.current).toEqual({});
    expect(kept.current).toEqual([1]);
    expect(saving.choice).toBe('device');
    expect(setup().saving.persisted<Array<number>>('kept', []).current).toEqual([1]);
  });

  it.each(['device', 'session'] as const)(
    'clear leaves the choice %s, so that the voter is not asked again',
    (choice) => {
      const { saving, data } = setup();
      saving.choose(choice, 'beforeQuestions');
      data.set({ a: 1 });
      saving.clear();
      expect(localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY)).toBeNull();
      expect(data.current).toEqual({});
      expect(setup().saving.choice).toBe(choice);
    }
  );

  it('clear removes every key when the voter has made no choice', () => {
    const { saving, data } = setup({ saveByDefault: true });
    data.set({ a: 1 });
    saving.clear();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    expect(data.current).toEqual({});
  });
});
