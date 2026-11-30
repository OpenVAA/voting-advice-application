/**
 * Whether the project's voter app is open, asked at most once a minute and never by two requests at once.
 *
 * The answer comes from an injected lookup; this module makes no database call of its own. Any failure of the lookup answers closed, so a voter pageview is never counted on a guess.
 */

/** How long one answer is kept when not given a TTL: one minute. */
const DEFAULT_TTL_MS = 60_000;

/**
 * Wrap a lookup in a cache with a single flight that fails closed.
 *
 * @param options.lookup - Answers whether the voter app is open; it may reject or throw.
 * @param options.now - The clock in epoch milliseconds.
 * @param options.ttlMs - How long an answer, a failed one included, is kept; default 60 000.
 * @returns A function answering whether the voter app is open. Its promise never rejects.
 */
export function createVoterAppOpen({
  lookup,
  now,
  ttlMs = DEFAULT_TTL_MS
}: {
  lookup: () => Promise<boolean>;
  now: () => number;
  ttlMs?: number;
}): () => Promise<boolean> {
  let cached: { value: boolean; at: number } | undefined;
  let inFlight: Promise<boolean> | undefined;

  async function ask(): Promise<boolean> {
    let value: boolean;
    try {
      value = (await lookup()) === true;
    } catch {
      value = false;
    }
    cached = { value, at: now() };
    return value;
  }

  return () => {
    if (cached && now() - cached.at < ttlMs) return Promise.resolve(cached.value);
    inFlight ??= ask().finally(() => {
      inFlight = undefined;
    });
    return inFlight;
  };
}
