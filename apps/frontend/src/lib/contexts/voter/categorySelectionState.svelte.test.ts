/**
 * `categorySelectionState`: what is selected when the categories that apply change, what is stored, and what an unusable stored value or the setting does.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOTER_DATA } from '#lib/privacy/index.ts';
import { categorySelectionState } from './categorySelectionState.svelte';
import { localStorageState } from '../utils/persistedState.svelte';
import type { CategorySelectionState } from './categorySelectionState.type';

const { key: KEY } = VOTER_DATA.deselectedCategories;

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

describe('categorySelectionState', () => {
  let cleanup: (() => void) | undefined;

  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup?.());

  function store(data: unknown): void {
    localStorage.setItem(KEY, JSON.stringify({ version: staticSettings.appVersion.version, data }));
  }

  function setup(applicable = ['a', 'b', 'c'], enabled = true) {
    let state!: CategorySelectionState;
    const source = $state({ applicable, enabled });
    cleanup = $effect.root(() => {
      state = categorySelectionState({
        applicable: () => source.applicable,
        isEnabled: () => source.enabled,
        store: localStorageState<ReadonlyArray<string>>(KEY, [], { persistDefault: false })
      });
    });
    flushSync();
    return { state, source };
  }

  it('selects every category, and stores nothing, until the voter chooses', () => {
    expect(setup().state.selected).toEqual(['a', 'b', 'c']);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps the choice over a reload', () => {
    setup().state.select(['c', 'a']);
    cleanup?.();
    expect(setup().state.selected).toEqual(['a', 'c']);
  });

  it('selects a category that becomes applicable, and keeps one deselected when it applies again', () => {
    const { state, source } = setup();
    state.select(['a', 'c']);
    source.applicable = ['a', 'd'];
    expect(state.selected).toEqual(['a', 'd']);
    state.select(['d']);
    source.applicable = ['a', 'b', 'c', 'd'];
    expect(state.selected).toEqual(['c', 'd']);
  });

  it('can have nothing selected', () => {
    const { state } = setup();
    state.select([]);
    expect(state.selected).toEqual([]);
  });

  it.each([{ x: 1 }, 'a', 3])('reads a stored %j as no choice', (data) => {
    store(data);
    expect(setup().state.selected).toEqual(['a', 'b', 'c']);
  });

  it('selects every category while the voter cannot choose', () => {
    store(['a']);
    const { state, source } = setup(undefined, false);
    state.select(['b']);
    expect(state.selected).toEqual(['a', 'b', 'c']);
    source.enabled = true;
    expect(state.selected).toEqual(['b', 'c']);
  });
});
