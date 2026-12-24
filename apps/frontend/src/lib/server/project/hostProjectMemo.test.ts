/**
 * The server's host-keyed memo of the project each host serves: keyed by the normalised host, one read per host in flight, a positive and a negative window, a limit on the age of an answer served without waiting, a bounded read that fails closed, the last good value kept and a cap on the hosts held, those that serve no project dropped first.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHostProjectSource } from './hostProjectMemo';
import type { HostProjectAnswer } from './hostProjectMemo';

const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

/** The answer for a host that serves {@link PROJECT_A}. */
const SERVES_A: HostProjectAnswer = { type: 'project', projectId: PROJECT_A };
/** The answer for a host that serves {@link PROJECT_B}. */
const SERVES_B: HostProjectAnswer = { type: 'project', projectId: PROJECT_B };

let clock = 0;
function now(): number {
  return clock;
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
    const a = Promise.withResolvers<string | null>();
    const b = Promise.withResolvers<string | null>();
    const read = vi.fn((host: string) => (host === 'a.test' ? a.promise : b.promise));
    const source = createHostProjectSource({ read, now });

    const first = source.resolve('a.test');
    const second = source.resolve('b.test');
    b.resolve(PROJECT_B);
    await flush();
    a.resolve(PROJECT_A);

    expect(await first).toEqual(SERVES_A);
    expect(await second).toEqual(SERVES_B);
    for (const [host, expected] of [
      ['a.test', SERVES_A],
      ['b.test', SERVES_B],
      ['a.test', SERVES_A],
      ['b.test', SERVES_B]
    ] as const) {
      expect(await source.resolve(host)).toEqual(expected);
    }
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keys by the normalised host, so a host spelt with case and a port makes no second read', async () => {
    const read = vi.fn(async () => PROJECT_A);
    const source = createHostProjectSource({ read, now });

    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(await source.resolve('A.TEST:443')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('makes one read for three concurrent calls of one host', async () => {
    const answer = Promise.withResolvers<string | null>();
    const read = vi.fn(() => answer.promise);
    const source = createHostProjectSource({ read, now });

    const calls = [source.resolve('a.test'), source.resolve('a.test'), source.resolve('A.test')];
    answer.resolve(PROJECT_A);

    expect(await Promise.all(calls)).toEqual([SERVES_A, SERVES_A, SERVES_A]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('keeps a project 60 s, then answers it at once while one background read refreshes it', async () => {
    const refreshed = Promise.withResolvers<string | null>();
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(PROJECT_A)
      .mockReturnValueOnce(refreshed.promise);
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    clock = 59_999;
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(1);

    clock = 60_001;
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(2);

    refreshed.resolve(PROJECT_B);
    await flush();
    expect(await source.resolve('a.test')).toEqual(SERVES_B);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps no project 10 s, then waits for a new read, so a host just verified is served within 10 s', async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(PROJECT_A);
    const source = createHostProjectSource({ read, now });

    expect(await source.resolve('a.test')).toEqual({ type: 'none' });
    clock = 9_999;
    expect(await source.resolve('a.test')).toEqual({ type: 'none' });
    expect(read).toHaveBeenCalledTimes(1);

    clock = 10_000;
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("answers unavailable when a host's first read fails, keeps no answer for it, and serves it once a read succeeds", async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(PROJECT_A);
    const source = createHostProjectSource({ read, now });

    expect(await source.resolve('a.test')).toEqual({ type: 'unavailable' });
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("answers unavailable when a host's first read takes longer than 2 s, aborting the read's signal", async () => {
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
    expect(await pending).toEqual({ type: 'unavailable' });
    expect(signals[0].aborted).toBe(true);

    expect(await source.resolve('a.test')).toEqual(SERVES_A);
  });

  it('keeps the last good project when a refresh fails', async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(PROJECT_A)
      .mockRejectedValueOnce(new Error('db down'));
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    clock = 60_000;
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    await flush();
    expect(read).toHaveBeenCalledTimes(2);
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
  });

  it('waits for a new read of a host idle past 120 s, so its first request gets the new project', async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(PROJECT_A)
      .mockResolvedValueOnce(PROJECT_B);
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    clock = 120_000;
    expect(await source.resolve('a.test')).toEqual(SERVES_B);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps the last good project when the read of a host idle past 120 s fails', async () => {
    const read = vi
      .fn<(host: string) => Promise<string | null>>()
      .mockResolvedValueOnce(PROJECT_A)
      .mockRejectedValueOnce(new Error('db down'));
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    clock = 120_000;
    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(2);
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

  it('drops hosts that serve no project before one that does', async () => {
    const read = vi.fn(async (host: string) => (host === 'a.test' ? PROJECT_A : null));
    const source = createHostProjectSource({ read, now, maxEntries: 3 });

    for (const host of ['a.test', 'n1.test', 'n2.test', 'n3.test', 'n4.test', 'n5.test']) await source.resolve(host);
    expect(read).toHaveBeenCalledTimes(6);

    expect(await source.resolve('a.test')).toEqual(SERVES_A);
    expect(read).toHaveBeenCalledTimes(6);
  });

  it('passes each read an AbortSignal', async () => {
    const read = vi.fn(async (_host: string, _signal: AbortSignal) => PROJECT_A);
    const source = createHostProjectSource({ read, now });

    await source.resolve('a.test');
    expect(read).toHaveBeenCalledWith('a.test', expect.any(AbortSignal));
  });
});
