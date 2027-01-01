/**
 * `pinnedQuestionState`: the pinned ids in the order pinned, what is stored and tracked, and what an unusable stored value or the setting does.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOTER_DATA } from '#lib/privacy/index.ts';
import { pinnedQuestionState } from './pinnedQuestionState.svelte';
import { localStorageState } from '../utils/persistedState.svelte';
import type { TrackingService } from '../app/tracking';
import type { PinnedQuestionState } from './pinnedQuestionState.type';

const { key: KEY } = VOTER_DATA.pinnedQuestions;

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

describe('pinnedQuestionState', () => {
  let cleanup: (() => void) | undefined;
  const track = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    track.mockClear();
  });
  afterEach(() => cleanup?.());

  function store(data: unknown): void {
    localStorage.setItem(KEY, JSON.stringify({ version: staticSettings.appVersion.version, data }));
  }

  function setup(enabled = true): { state: PinnedQuestionState; setEnabled: (value: boolean) => void } {
    let state!: PinnedQuestionState;
    const source = $state({ enabled });
    cleanup = $effect.root(() => {
      state = pinnedQuestionState({
        track: track as unknown as TrackingService['track'],
        isEnabled: () => source.enabled,
        store: localStorageState<ReadonlyArray<string>>(KEY, [])
      });
    });
    flushSync();
    return { state, setEnabled: (value) => (source.enabled = value) };
  }

  it('keeps the ids in the order pinned, and unpins', () => {
    const { state } = setup();
    for (const id of ['b', 'a', 'c', 'a']) state.toggle(id);
    flushSync();
    expect(state.ids).toEqual(['b', 'c']);
    expect(state.isPinned('b')).toBe(true);
    expect(state.isPinned('a')).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY)!).data).toEqual(['b', 'c']);
    expect(track.mock.calls.slice(-2)).toEqual([
      ['question_pin', { questionId: 'c', pinned: true }],
      ['question_pin', { questionId: 'a', pinned: false }]
    ]);
  });

  it('reads what was stored', () => {
    store(['x', 'y']);
    expect(setup().state.ids).toEqual(['x', 'y']);
  });

  it.each([{ x: 1 }, 'x', 3])('reads a stored %j as no pins', (data) => {
    store(data);
    expect(setup().state.ids).toEqual([]);
  });

  it('leaves out stored items that are not ids, and repeated ones', () => {
    store(['x', 1, null, 'x', 'y']);
    expect(setup().state.ids).toEqual(['x', 'y']);
  });

  it('has no pins while pinning is off, and has them again when it is on', () => {
    store(['x']);
    const { state, setEnabled } = setup(false);
    state.toggle('y');
    expect(state.enabled).toBe(false);
    expect(state.ids).toEqual([]);
    expect(track).not.toHaveBeenCalled();
    setEnabled(true);
    flushSync();
    expect(state.ids).toEqual(['x']);
  });
});
