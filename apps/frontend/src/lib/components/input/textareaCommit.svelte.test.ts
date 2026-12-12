/**
 * `createTextareaCommit`: the typed text is committed once typing has paused, at once on `flush`, and when its owner is destroyed; the commit goes to the `onChange` given with the text it holds, and the pending text is shown until then.
 */

import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTextareaCommit, TEXTAREA_COMMIT_DELAY_MS } from './textareaCommit.svelte';
import type { TextareaCommit, TextareaReport, TypedText } from './textareaCommit.svelte';

let cleanup: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
});

/** Create a commit state inside an effect root, as a component would at initialisation, with a `commit` that hands the typed text to the report. */
function create(): { commits: TextareaCommit; commit: ReturnType<typeof vi.fn> } {
  const commit = vi.fn((typed: TypedText, report: TextareaReport) => report?.(typed));
  let commits: TextareaCommit | undefined;
  cleanup = $effect.root(() => {
    commits = createTextareaCommit({ delayMs: TEXTAREA_COMMIT_DELAY_MS, commit });
  });
  flushSync();
  return { commits: commits!, commit };
}

describe('createTextareaCommit', () => {
  it('commits the text once typing has paused, and holds it as pending until then', () => {
    const onChange = vi.fn();
    const { commits } = create();
    commits.type('a', onChange);
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS - 1);
    commits.type('abc', onChange);
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS - 1);
    expect(onChange).not.toHaveBeenCalled();
    expect(commits.isPending).toBe(true);
    expect(commits.pendingText).toBe('abc');
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
    expect(commits.isPending).toBe(false);
    expect(commits.pendingText).toBeUndefined();
  });

  it('commits at once on flush, and not again when the pause ends', () => {
    const onChange = vi.fn();
    const { commits } = create();
    commits.type('abc', onChange);
    commits.flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS * 2);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('makes no commit on flush when nothing is pending', () => {
    const { commits, commit } = create();
    commits.flush();
    expect(commit).not.toHaveBeenCalled();
  });

  it('commits a pending text when its owner is destroyed', () => {
    const onChange = vi.fn();
    const { commits } = create();
    commits.type('abc', onChange);
    cleanup?.();
    cleanup = undefined;
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
  });

  it('commits to the onChange given with the latest text, not to an earlier one', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { commits } = create();
    commits.type('ab', first);
    commits.type('abc', second);
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenLastCalledWith('abc');
  });

  it('commits typed locales as they were typed', () => {
    const onChange = vi.fn();
    const { commits } = create();
    commits.type({ en: 'abc', fi: 'def' }, onChange);
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS);
    expect(onChange).toHaveBeenLastCalledWith({ en: 'abc', fi: 'def' });
  });
});
