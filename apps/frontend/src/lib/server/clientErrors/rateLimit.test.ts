import { describe, expect, it } from 'vitest';
import { createTokenBucket } from './rateLimit';

/**
 * The token bucket: it admits a burst up to its capacity, refuses and counts beyond it, and refills with the clock it is given and nothing else.
 */

/**
 * A bucket of three tokens refilling one per second, with a clock the test moves.
 */
function bucketWithClock() {
  const clock = { now: 1_000_000 };
  const bucket = createTokenBucket({ capacity: 3, refillPerSecond: 1, now: () => clock.now });
  return { bucket, clock };
}

describe('createTokenBucket', () => {
  it('admits up to its capacity and refuses the next', () => {
    const { bucket } = bucketWithClock();
    expect([bucket.take(), bucket.take(), bucket.take(), bucket.take()]).toEqual([true, true, true, false]);
  });

  it('counts the refusals and clears the count when it is taken', () => {
    const { bucket } = bucketWithClock();
    for (let i = 0; i < 4; i++) bucket.take();
    expect(bucket.takeDropped()).toBe(1);
    expect(bucket.takeDropped()).toBe(0);
  });

  it('refills one token per second', () => {
    const { bucket, clock } = bucketWithClock();
    for (let i = 0; i < 3; i++) bucket.take();
    expect(bucket.take()).toBe(false);
    clock.now += 1000;
    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(false);
  });

  it('never refills past its capacity after a long idle', () => {
    const { bucket, clock } = bucketWithClock();
    bucket.take();
    clock.now += 3_600_000;
    expect([bucket.take(), bucket.take(), bucket.take(), bucket.take()]).toEqual([true, true, true, false]);
  });

  it('adds no token when the clock goes backwards', () => {
    const { bucket, clock } = bucketWithClock();
    for (let i = 0; i < 3; i++) bucket.take();
    clock.now -= 10_000;
    expect(bucket.take()).toBe(false);
  });

  it('adds no token when the clock answers NaN', () => {
    const { bucket, clock } = bucketWithClock();
    for (let i = 0; i < 3; i++) bucket.take();
    clock.now = Number.NaN;
    expect(bucket.take()).toBe(false);
  });
});
