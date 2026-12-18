/**
 * A `fetch` whose every request is also abandoned when `signal` aborts.
 * @param base - The `fetch` to call.
 * @param signal - The signal to add to each request's own, if any.
 * @returns The bound `fetch`, or `base` itself when there is no signal.
 */
export function withSignal(base: typeof fetch, signal: AbortSignal | undefined): typeof fetch {
  if (!signal) return base;
  return (input, init) =>
    base(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal });
}
