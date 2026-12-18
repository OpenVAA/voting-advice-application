/**
 * The server's host-keyed memo of the project each host serves: keyed by the normalised host, one read per host in flight, a positive and a negative window, a bounded first read that fails closed, the last good value kept and a cap on the hosts held.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHostProjectSource } from './hostProjectMemo';

const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

let clock = 0;
function now(): number {
  return clock;
}

/** A promise with its settle functions exposed. */
function deferred<TValue>() {
  let resolve!: (value: TValue) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<TValue>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Let the background read started by the last call settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

beforeEach(() => {
  clock = 0;
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createHostProjectSource', () => {
  it('answers each host its own project when two reads settle out of order, and goes on doing so with no further read', async () => {
    const a = deferred<string | null>();
    const b = deferred<string | null>();
    const read = vi.fn((host: string) => (host === 'a.test' ? a.promise : b.promise));
    const source = createHostProjectSource({ read, now });

    const first = source.resolve('a.test');
    const second = source.resolve('b.test');
    b.resolve(PROJECT_B);
    await flush();
    a.resolve(PROJECT_A);

    expect(await first).toBe(PROJECT_A);
    expect(await second).toBe(PROJECT_B);
    for (const [host, expected] of [
      ['a.test', PROJECT_A],
      ['b.test', PROJECT_B],
      ['a.test', PROJECT_A],
      ['b.test', PROJECT_B]
    ] as const) {
      expect(await source.resolve(host)).toBe(expected);
    }
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keys by the normalised host, so a host spelt with case and a port makes no second read', async () => {
    const read = vi.fn(async () => PROJECT_A);
    const source = createHostProjectSource({ read, now });

    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    expect(await source.resolve('A.TEST:443')).toBe(PROJECT_A);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('makes one read for three concurrent calls of one host', async () => {
    const answer = deferred<string | null>();
    const read = vi.fn(() => answer.promise);
    const source = createHostProjectSource({ read, now });

    const calls = [source.resolve('a.test'), source.resolve('a.test'), source.resolve('A.test')];
    answer.resolve(PROJECT_A);

    expect(await Promise.all(calls)).toEqual([PROJECT_A, PROJECT_A, PROJECT_A]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('keeps a project 60 s, then answers it at once while one background read refreshes it', async () => {
    const refreshed = deferred<string | null>();
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(PROJECT_A)
      .mockReturnValueOnce(refreshed.promise);
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    clock = 59_999;
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    expect(read).toHaveBeenCalledTimes(1);

    clock = 60_001;
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    expect(read).toHaveBeenCalledTimes(2);

    refreshed.resolve(PROJECT_B);
    await flush();
    expect(await source.resolve('a.test')).toBe(PROJECT_B);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps no project 10 s, then waits for a new read, so a host just verified is served within 10 s', async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(PROJECT_A);
    const source = createHostProjectSource({ read, now });

    expect(await source.resolve('a.test')).toBeNull();
    clock = 9_999;
    expect(await source.resolve('a.test')).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);

    clock = 10_000;
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("answers 'unavailable' when a host's first read fails, keeps no answer for it, and serves it once a read succeeds", async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(PROJECT_A);
    const source = createHostProjectSource({ read, now });

    expect(await source.resolve('a.test')).toBe('unavailable');
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("answers 'unavailable' when a host's first read takes longer than 2 s, aborting the read's signal", async () => {
    vi.useFakeTimers();
    const signals: Array<AbortSignal> = [];
    const read = vi
      .fn<(host: string, signal: AbortSignal) => Promise<string | null>>()
      .mockImplementationOnce((_host, signal) => {
        signals.push(signal);
        return new Promise<string | null>(() => undefined);
      })
      .mockResolvedValueOnce(PROJECT_A);
    const source = createHostProjectSource({ read, now });

    const pending = source.resolve('a.test');
    await vi.advanceTimersByTimeAsync(1_999);
    expect(signals[0].aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBe('unavailable');
    expect(signals[0].aborted).toBe(true);

    expect(await source.resolve('a.test')).toBe(PROJECT_A);
  });

  it('keeps the last good project when a refresh fails', async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(PROJECT_A)
      .mockRejectedValueOnce(new Error('db down'));
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    clock = 60_000;
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
    await flush();
    expect(read).toHaveBeenCalledTimes(2);
    expect(await source.resolve('a.test')).toBe(PROJECT_A);
  });

  it('holds at most maxEntries hosts, evicting the oldest', async () => {
    const read = vi.fn(async (host: string) => `${host}-project`);
    const source = createHostProjectSource({ read, now, maxEntries: 3 });

    for (const host of ['a.test', 'b.test', 'c.test', 'd.test']) await source.resolve(host);
    expect(read).toHaveBeenCalledTimes(4);

    for (const host of ['b.test', 'c.test', 'd.test']) await source.resolve(host);
    expect(read).toHaveBeenCalledTimes(4);

    await source.resolve('a.test');
    expect(read).toHaveBeenCalledTimes(5);

    await source.resolve('b.test');
    expect(read).toHaveBeenCalledTimes(6);
    for (const host of ['a.test', 'd.test', 'b.test']) await source.resolve(host);
    expect(read).toHaveBeenCalledTimes(6);
  });

  it('passes each read an AbortSignal', async () => {
    const read = vi.fn(async (_host: string, _signal: AbortSignal) => PROJECT_A);
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    expect(read).toHaveBeenCalledWith('a.test', expect.any(AbortSignal));
  });
});
