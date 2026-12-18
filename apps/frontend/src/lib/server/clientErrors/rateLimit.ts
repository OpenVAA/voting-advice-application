/**
 * A token bucket that admits a burst up to its capacity and then a steady rate, counting what it refuses.
 *
 * It refills from the clock it is given on each call, so no timer runs. A clock that goes backwards or answers something other than a finite number adds no token.
 */

/** A token bucket. */
export type TokenBucket = {
  /**
   * Take one token.
   *
   * @returns `true` when a token was taken; `false` when the bucket was empty, which is counted.
   */
  take(): boolean;
  /**
   * The number of refusals since the last call, which is then cleared.
   */
  takeDropped(): number;
};

/**
 * Create a full token bucket.
 *
 * @param options.capacity - The most tokens held, and the burst admitted from full.
 * @param options.refillPerSecond - The tokens added per second of the clock.
 * @param options.now - The clock in epoch milliseconds; `Date.now` by default.
 * @returns The bucket.
 */
export function createTokenBucket({
  capacity,
  refillPerSecond,
  now = Date.now
}: {
  capacity: number;
  refillPerSecond: number;
  now?: () => number;
}): TokenBucket {
  let tokens = capacity;
  let refilledAt = now();
  let dropped = 0;

  /** Add the tokens earned since the last refill, up to the capacity. */
  function refill(): void {
    const time = now();
    const elapsed = time - refilledAt;
    if (!Number.isFinite(elapsed) || elapsed <= 0) {
      if (Number.isFinite(time) && !Number.isFinite(refilledAt)) refilledAt = time;
      return;
    }
    tokens = Math.min(capacity, tokens + (elapsed / 1000) * refillPerSecond);
    refilledAt = time;
  }

  return {
    take() {
      refill();
      if (tokens >= 1) {
        tokens -= 1;
        return true;
      }
      dropped += 1;
      return false;
    },
    takeDropped() {
      const count = dropped;
      dropped = 0;
      return count;
    }
  };
}
