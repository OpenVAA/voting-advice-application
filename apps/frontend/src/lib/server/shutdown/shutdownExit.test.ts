/**
 * The bounded exit of a production server after its drain, driven with an `EventEmitter` standing in for the process and injected timer, exit and log.
 *
 * @vitest-environment node
 */

import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { registerShutdownExit, SHUTDOWN_EXIT_GRACE_MS } from './shutdownExit';
import { FORWARD_TIMEOUT_MS } from '../analytics/providers/posthog';

/** The margin the frontend service's stop timeout keeps after `SHUTDOWN_TIMEOUT`, copied from the stop-timeout precondition in `infra/modules/frontend-service/service.tf`: a change to one must be made to the other. */
const STOP_MARGIN_MS = 15_000;

/**
 * A timer double that records what was armed and can fire it.
 *
 * @returns The `setTimer` to inject, the armed calls and their handles.
 */
function fakeTimer() {
  const armed: Array<{ callback: () => void; ms: number; unref: ReturnType<typeof vi.fn> }> = [];
  const setTimer = vi.fn((callback: () => void, ms: number) => {
    const unref = vi.fn();
    armed.push({ callback, ms, unref });
    return { unref };
  });
  return { setTimer, armed };
}

describe('registerShutdownExit', () => {
  it('arms nothing and never exits before the shutdown event', () => {
    const target = new EventEmitter();
    const { setTimer } = fakeTimer();
    const exit = vi.fn();

    registerShutdownExit({ target, setTimer, exit, emit: vi.fn() });
    target.emit('SIGTERM', 'SIGTERM');

    expect(setTimer).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it('arms one unref’d timer of the grace on the shutdown event', () => {
    const target = new EventEmitter();
    const { setTimer, armed } = fakeTimer();
    const exit = vi.fn();

    registerShutdownExit({ target, setTimer, exit, emit: vi.fn() });
    target.emit('sveltekit:shutdown', 'SIGTERM');

    expect(armed).toHaveLength(1);
    expect(armed[0].ms).toBe(SHUTDOWN_EXIT_GRACE_MS);
    expect(armed[0].unref).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
  });

  it('writes one fixed warning line and exits once with 0 when the timer fires', () => {
    const target = new EventEmitter();
    const { setTimer, armed } = fakeTimer();
    const exit = vi.fn();
    const emit = vi.fn();

    registerShutdownExit({ target, setTimer, exit, emit });
    target.emit('sveltekit:shutdown', 'SIGTERM');
    armed[0].callback();

    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]).toHaveLength(1);
    expect(typeof emit.mock.calls[0][0]).toBe('string');
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('arms nothing more on a second shutdown event and leaves no listener behind', () => {
    const target = new EventEmitter();
    const { setTimer } = fakeTimer();

    registerShutdownExit({ target, setTimer, exit: vi.fn(), emit: vi.fn() });
    target.emit('sveltekit:shutdown', 'SIGTERM');
    target.emit('sveltekit:shutdown', 'SIGTERM');

    expect(setTimer).toHaveBeenCalledTimes(1);
    expect(target.listenerCount('sveltekit:shutdown')).toBe(0);
  });

  it('leaves the analytics forward its timeout and stays inside the stop margin', () => {
    expect(SHUTDOWN_EXIT_GRACE_MS - FORWARD_TIMEOUT_MS).toBeGreaterThanOrEqual(500);
    expect(SHUTDOWN_EXIT_GRACE_MS).toBeLessThan(STOP_MARGIN_MS);
  });

  it('attaches its listener to the process when no target is given', () => {
    const before = process.listenerCount('sveltekit:shutdown');
    const once = vi.spyOn(process, 'once');

    registerShutdownExit({ setTimer: fakeTimer().setTimer, exit: vi.fn(), emit: vi.fn() });

    try {
      expect(process.listenerCount('sveltekit:shutdown')).toBe(before + 1);
    } finally {
      for (const [event, listener] of once.mock.calls) process.removeListener(event, listener);
      once.mockRestore();
    }
  });
});
