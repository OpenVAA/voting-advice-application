/**
 * The registry behind the Admin App's one leave guard: what is dirty, which work is brought into view, and what is let go.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { discardUnsavedWork, hasUnsavedWork, keepUnsavedWork, registerUnsavedWork } from './unsavedWork.svelte';

let cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  cleanups = [];
});

function register(dirty: boolean) {
  const work = { isDirty: vi.fn(() => dirty), keep: vi.fn(), discard: vi.fn() };
  cleanups.push(registerUnsavedWork(work));
  return work;
}

describe('the registry of unsaved work', () => {
  it('holds nothing unsaved while no registered work is dirty', () => {
    expect(hasUnsavedWork()).toBe(false);
    register(false);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('is unsaved while one work is dirty, and no longer once that work is removed', () => {
    register(false);
    const remove = registerUnsavedWork({ isDirty: () => true });
    expect(hasUnsavedWork()).toBe(true);
    remove();
    expect(hasUnsavedWork()).toBe(false);
  });

  it('brings the first dirty work into view, and lets go of every dirty one', () => {
    const clean = register(false);
    const first = register(true);
    const second = register(true);
    keepUnsavedWork();
    expect(first.keep).toHaveBeenCalledOnce();
    expect(second.keep).not.toHaveBeenCalled();
    discardUnsavedWork();
    expect(first.discard).toHaveBeenCalledOnce();
    expect(second.discard).toHaveBeenCalledOnce();
    expect(clean.keep).not.toHaveBeenCalled();
    expect(clean.discard).not.toHaveBeenCalled();
  });
});
