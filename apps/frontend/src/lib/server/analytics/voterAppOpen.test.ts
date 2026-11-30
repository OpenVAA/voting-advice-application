/**
 * The cached voter-open answer: one lookup a minute at most, one in flight at a time, and closed whenever the lookup fails.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { createVoterAppOpen } from './voterAppOpen';

const TTL = 60_000;

/** A lookup whose calls resolve only when the test settles them. */
function pendingLookup(): {
  lookup: () => Promise<boolean>;
  settle(value: boolean | Error): void;
  calls(): number;
} {
  const waiting: Array<{ resolve: (v: boolean) => void; reject: (e: Error) => void }> = [];
  let count = 0;
  return {
    lookup: () => {
      count++;
      return new Promise<boolean>((resolve, reject) => waiting.push({ resolve, reject }));
    },
    settle: (value) => {
      const next = waiting.shift();
      if (value instanceof Error) next?.reject(value);
      else next?.resolve(value);
    },
    calls: () => count
  };
}

describe('createVoterAppOpen', () => {
  it('answers what the lookup answers', async () => {
    expect(await createVoterAppOpen({ lookup: () => Promise.resolve(true), now: () => 0 })()).toBe(true);
    expect(await createVoterAppOpen({ lookup: () => Promise.resolve(false), now: () => 0 })()).toBe(false);
  });

  it('caches an answer for 60 s by default', async () => {
    let clock = 1000;
    const lookup = vi.fn(() => Promise.resolve(true));
    const voterAppOpen = createVoterAppOpen({ lookup, now: () => clock });

    await voterAppOpen();
    clock += TTL - 1;
    await voterAppOpen();
    expect(lookup).toHaveBeenCalledTimes(1);

    clock += 1;
    await voterAppOpen();
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('shares one lookup among calls made while it is pending', async () => {
    const pending = pendingLookup();
    const voterAppOpen = createVoterAppOpen({ lookup: pending.lookup, now: () => 0 });

    const answers = Promise.all([voterAppOpen(), voterAppOpen(), voterAppOpen()]);
    pending.settle(true);

    expect(await answers).toStrictEqual([true, true, true]);
    expect(pending.calls()).toBe(1);
  });

  it('answers closed when the lookup rejects', async () => {
    const voterAppOpen = createVoterAppOpen({ lookup: () => Promise.reject(new Error('down')), now: () => 0 });

    expect(await voterAppOpen()).toBe(false);
  });

  it('answers closed when the lookup throws synchronously', async () => {
    const voterAppOpen = createVoterAppOpen({
      lookup: () => {
        throw new Error('down');
      },
      now: () => 0
    });

    expect(await voterAppOpen()).toBe(false);
  });

  it('keeps a failed answer no longer than the TTL', async () => {
    let clock = 0;
    let fail = true;
    const lookup = vi.fn(() => (fail ? Promise.reject(new Error('down')) : Promise.resolve(true)));
    const voterAppOpen = createVoterAppOpen({ lookup, now: () => clock });

    expect(await voterAppOpen()).toBe(false);
    fail = false;
    clock += TTL;

    expect(await voterAppOpen()).toBe(true);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('honours a given TTL', async () => {
    let clock = 0;
    const lookup = vi.fn(() => Promise.resolve(true));
    const voterAppOpen = createVoterAppOpen({ lookup, now: () => clock, ttlMs: 10 });

    await voterAppOpen();
    clock += 10;
    await voterAppOpen();

    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
