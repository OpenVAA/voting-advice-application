/**
 * The project-keyed memo the server's per-project values share: one read per project per window, one pending read shared by every caller, a bounded wait for the first read, a bound on every read, the last good value kept, a retry backoff, and `forget`.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProjectMemo } from './projectMemo';
import type { MockInstance } from 'vitest';
import type { ProjectMemoOptions } from './projectMemo';

const FAILURE = 'Reading the value failed';

let clock = 0;
function now(): number {
  return clock;
}
let warn: MockInstance<typeof log.warn>;

type Read = ProjectMemoOptions<string>['read'];

/** A memo over `read` with a window of 1,000 ms, a first-read wait of 100 ms, a read bound of 500 ms and no backoff, unless overridden. */
function memoOf(read: Read, options: Partial<ProjectMemoOptions<string>> = {}) {
  return createProjectMemo<string>({
    read,
    now,
    maxAgeMs: 1_000,
    firstReadTimeoutMs: 100,
    readTimeoutMs: 500,
    failureMessage: FAILURE,
    ...options
  });
}

/** Let the background read started by the last call settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

beforeEach(() => {
  clock = 0;
  warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createProjectMemo', () => {
  it('awaits the first read, passing it the project and a signal, and makes no read inside the window', async () => {
    const read = vi.fn<Read>(async () => 'a');
    const memo = memoOf(read);

    expect(await memo.get('p1')).toBe('a');
    clock = 999;
    expect(await memo.get('p1')).toBe('a');
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith('p1', expect.any(AbortSignal));
  });

  it('answers each project its own value when two reads settle out of order, and goes on doing so with no further read', async () => {
    const p1 = Promise.withResolvers<string>();
    const p2 = Promise.withResolvers<string>();
    const read = vi.fn<Read>((projectId) => (projectId === 'p1' ? p1.promise : p2.promise));
    const memo = memoOf(read);

    const first = memo.get('p1');
    const second = memo.get('p2');
    p2.resolve('b');
    await flush();
    p1.resolve('a');

    expect(await first).toBe('a');
    expect(await second).toBe('b');
    expect(await memo.get('p1')).toBe('a');
    expect(await memo.get('p2')).toBe('b');
    expect(read.mock.calls.map(([projectId]) => projectId)).toEqual(['p1', 'p2']);
  });

  it('makes one read for two concurrent first calls of one project', async () => {
    const answer = Promise.withResolvers<string>();
    const read = vi.fn<Read>(() => answer.promise);
    const memo = memoOf(read);

    const calls = [memo.get('p1'), memo.get('p1')];
    answer.resolve('a');

    expect(await Promise.all(calls)).toEqual(['a', 'a']);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('answers the held value at once after the window, refreshes once in the background, then answers the new one', async () => {
    const refreshed = Promise.withResolvers<string>();
    const read = vi.fn<Read>().mockResolvedValueOnce('a').mockReturnValueOnce(refreshed.promise);
    const memo = memoOf(read);

    await memo.get('p1');
    clock = 1_000;
    expect(await Promise.all([memo.get('p1'), memo.get('p1')])).toEqual(['a', 'a']);
    expect(read).toHaveBeenCalledTimes(2);

    refreshed.resolve('b');
    await flush();
    expect(await memo.get('p1')).toBe('b');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps the last good value when a refresh fails, and warns once per run of failures, naming the project', async () => {
    const down = new Error('down');
    const read = vi
      .fn<Read>()
      .mockResolvedValueOnce('a')
      .mockRejectedValueOnce(down)
      .mockRejectedValueOnce(new Error('still down'))
      .mockResolvedValueOnce('b')
      .mockRejectedValueOnce(new Error('down again'));
    const memo = memoOf(read);
    await memo.get('p1');

    clock = 1_000;
    for (let i = 0; i < 3; i++) {
      expect(await memo.get('p1')).toBe('a');
      await flush();
    }
    expect(warn.mock.calls).toEqual([[FAILURE, { err: down, projectId: 'p1' }]]);
    expect(await memo.get('p1')).toBe('b');

    clock = 2_000;
    expect(await memo.get('p1')).toBe('b');
    await flush();
    expect(read).toHaveBeenCalledTimes(5);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('never rejects, even when the read throws synchronously', async () => {
    const memo = memoOf(() => {
      throw new Error('sync boom');
    });

    await expect(memo.get('p1')).resolves.toBeUndefined();
  });

  it("forget drops one project's entry, so its next call reads again, and leaves the others", async () => {
    let reads = 0;
    const read = vi.fn<Read>(async (projectId) => `${projectId}-${++reads}`);
    const memo = memoOf(read);
    await memo.get('p1');
    await memo.get('p2');

    memo.forget('p1');

    expect(await memo.get('p1')).toBe('p1-3');
    expect(await memo.get('p2')).toBe('p2-2');
    expect(read).toHaveBeenCalledTimes(3);
  });
});

describe('the retry backoff', () => {
  it('reads a failed project again at the next call when there is none', async () => {
    const read = vi.fn<Read>().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('a');
    const memo = memoOf(read);

    expect(await memo.get('p1')).toBeUndefined();
    expect(await memo.get('p1')).toBe('a');
  });

  it('retries a failing refresh of a held value no sooner than the backoff', async () => {
    const read = vi
      .fn<Read>()
      .mockResolvedValueOnce('a')
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('b');
    const memo = memoOf(read, { retryBackoffMs: 50 });

    await memo.get('p1');
    clock = 1_000;
    await memo.get('p1');
    await flush();
    expect(read).toHaveBeenCalledTimes(2);

    clock = 1_049;
    expect(await memo.get('p1')).toBe('a');
    await flush();
    expect(read).toHaveBeenCalledTimes(2);

    clock = 1_050;
    await memo.get('p1');
    await flush();
    expect(read).toHaveBeenCalledTimes(3);
    expect(await memo.get('p1')).toBe('b');
  });

  it('keeps one project in its backoff without holding back another', async () => {
    const read = vi.fn<Read>(async (projectId) => {
      if (projectId === 'p1') throw new Error('down');
      return 'b';
    });
    const memo = memoOf(read, { retryBackoffMs: 50 });

    expect(await memo.get('p1')).toBeUndefined();
    expect(await memo.get('p2')).toBe('b');
    expect(await memo.get('p1')).toBeUndefined();
    expect(read.mock.calls.map(([projectId]) => projectId)).toEqual(['p1', 'p2']);
  });
});

describe('the bounds', () => {
  /** A read that never settles on its own, recording the signals it was given. */
  function hangingRead() {
    const signals = new Array<AbortSignal>();
    const read = vi.fn<Read>((_projectId, signal) => {
      signals.push(signal);
      return new Promise<string>(() => undefined);
    });
    return { read, signals };
  }

  it('answers undefined to a caller whose first read overruns the wait, and its late value to the next call with no new read', async () => {
    vi.useFakeTimers();
    const answer = Promise.withResolvers<string>();
    const read = vi.fn<Read>(() => answer.promise);
    const memo = memoOf(read);

    const pending = memo.get('p1');
    await vi.advanceTimersByTimeAsync(100);
    expect(await pending).toBeUndefined();

    answer.resolve('a');
    await flush();
    expect(await memo.get('p1')).toBe('a');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('aborts a first read that never settles once it has run for the read bound, and the next call reads again', async () => {
    vi.useFakeTimers();
    const { read, signals } = hangingRead();
    const memo = memoOf(read);

    const first = memo.get('p1');
    await vi.advanceTimersByTimeAsync(100);
    expect(await first).toBeUndefined();
    await vi.advanceTimersByTimeAsync(399);
    expect(signals[0].aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0].aborted).toBe(true);

    read.mockResolvedValueOnce('a');
    expect(await memo.get('p1')).toBe('a');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('aborts a refresh that never settles, keeps the held value, and the next call reads again', async () => {
    vi.useFakeTimers();
    const { read, signals } = hangingRead();
    read.mockResolvedValueOnce('a');
    const memo = memoOf(read);
    await memo.get('p1');

    clock = 1_000;
    expect(await memo.get('p1')).toBe('a');
    await vi.advanceTimersByTimeAsync(500);
    expect(signals[0].aborted).toBe(true);

    read.mockResolvedValueOnce('b');
    expect(await memo.get('p1')).toBe('a');
    await flush();
    expect(await memo.get('p1')).toBe('b');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('answers a call made during the retry backoff without waiting', async () => {
    vi.useFakeTimers();
    const { read } = hangingRead();
    const memo = memoOf(read, { firstReadTimeoutMs: 500, retryBackoffMs: 50 });

    const first = memo.get('p1');
    await vi.advanceTimersByTimeAsync(500);
    expect(await first).toBeUndefined();

    let settled = false;
    void memo.get('p1').then(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
