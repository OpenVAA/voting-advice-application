/**
 * The signal-bound `fetch`: every request it makes is also abandoned when the bound signal aborts, and with no signal it is the base `fetch` itself.
 *
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';
import { withSignal } from './withSignal';

function recordingFetch() {
  return vi.fn<typeof fetch>(async () => new Response('ok'));
}

describe('withSignal', () => {
  it('passes the bound signal to a request that carries none', async () => {
    const base = recordingFetch();
    const controller = new AbortController();
    await withSignal(base, controller.signal)('https://x.test/a', { method: 'POST' });
    const init = base.mock.calls[0][1]!;
    expect(init.method).toBe('POST');
    expect(init.signal).toBe(controller.signal);
  });

  it("aborts a request when either the bound signal or the request's own aborts", async () => {
    for (const abortBound of [true, false]) {
      const base = recordingFetch();
      const bound = new AbortController();
      const own = new AbortController();
      await withSignal(base, bound.signal)('https://x.test/a', { signal: own.signal });
      const signal = base.mock.calls[0][1]!.signal!;
      expect(signal.aborted).toBe(false);
      (abortBound ? bound : own).abort();
      expect(signal.aborted).toBe(true);
    }
  });

  it('answers the base fetch itself, passing no signal, when there is none', async () => {
    const base = recordingFetch();
    const bound = withSignal(base, undefined);
    expect(bound).toBe(base);
    await bound('https://x.test/a');
    expect(base.mock.calls[0][1]).toBeUndefined();
  });
});
