/**
 * `holdUnsavedNavigation`, with its `beforeNavigate` callback captured and `onMount` run at once: which navigations it cancels and asks about, the ones it lets through, and the guard it registers for the logout.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdUnsavedNavigation } from './holdUnsavedNavigation.svelte';
import { hasActiveNavigationGuard, holdNavigationWhile, leaveUnasked } from './navigationGuards';
import type { HeldLeave } from './holdUnsavedNavigation.svelte';

/** A navigation as far as the guard reads one. */
type FakeNavigation = { cancel: () => void; type?: string; delta?: number; to: { url: URL } | null };

const { cleanups, goto, navigationCallbacks } = vi.hoisted(() => ({
  cleanups: [] as Array<() => void>,
  goto: vi.fn(async (_url: URL) => undefined),
  navigationCallbacks: [] as Array<(navigation: FakeNavigation) => void>
}));

vi.mock('svelte', () => ({
  onMount: (fn: () => (() => void) | void) => {
    const cleanup = fn();
    if (cleanup) cleanups.push(cleanup);
  }
}));

vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  beforeNavigate: (callback: (navigation: FakeNavigation) => void) => {
    navigationCallbacks.push(callback);
  },
  goto
}));

const NEXT = new URL('/next', window.location.href);

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  navigationCallbacks.length = 0;
  goto.mockClear();
  vi.restoreAllMocks();
});

/** Install the guard. */
function install(isActive: () => boolean) {
  const ask = vi.fn<(leave: HeldLeave) => void>();
  const hold = holdUnsavedNavigation({ isActive, ask, keep: vi.fn(), discard: vi.fn() });
  return { ask, hold };
}

/** Run the captured callbacks over a navigation, and say whether it was cancelled. */
function navigate(navigation: Partial<FakeNavigation> = {}): boolean {
  let cancelled = false;
  for (const callback of navigationCallbacks)
    callback({
      to: { url: NEXT },
      ...navigation,
      cancel: () => {
        cancelled = true;
      }
    });
  return cancelled;
}

function unloadPrevented(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('holdUnsavedNavigation', () => {
  it('while active, cancels a navigation, asks with its address and prevents an unload', () => {
    const { ask } = install(() => true);
    expect(navigate()).toBe(true);
    expect(ask).toHaveBeenCalledWith({ url: NEXT, delta: undefined });
    expect(unloadPrevented()).toBe(true);
  });

  it('asks a Back or Forward with the number of entries it moves', () => {
    const { ask } = install(() => true);
    navigate({ type: 'popstate', delta: -1 });
    expect(ask).toHaveBeenCalledWith({ url: NEXT, delta: -1 });
  });

  it('while inactive, lets a navigation through and prevents no unload', () => {
    const { ask } = install(() => false);
    expect(navigate()).toBe(false);
    expect(ask).not.toHaveBeenCalled();
    expect(unloadPrevented()).toBe(false);
  });

  it('does not cancel a navigation made through `leaveUnasked`', async () => {
    const { ask } = install(() => true);
    let cancelled: boolean | undefined;
    await leaveUnasked(async () => {
      cancelled = navigate();
    });
    expect(cancelled).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it('does not cancel a navigation while navigations are held', async () => {
    const { ask } = install(() => true);
    let cancelled: boolean | undefined;
    await holdNavigationWhile(async () => {
      cancelled = navigate();
    });
    expect(cancelled).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it('follows an agreed navigation with `goto` and lets it through once', () => {
    const { hold } = install(() => true);
    hold.follow({ url: NEXT });
    expect(goto).toHaveBeenCalledWith(NEXT);
    expect(navigate()).toBe(false);
    expect(navigate()).toBe(true);
  });

  it('follows an agreed Back or Forward with `history.go`', () => {
    const go = vi.spyOn(history, 'go').mockImplementation(() => undefined);
    const { hold } = install(() => true);
    hold.follow({ url: NEXT, delta: -2 });
    expect(go).toHaveBeenCalledWith(-2);
    expect(goto).not.toHaveBeenCalled();
  });

  it('follows a Back or Forward agreed while it is being asked only once SvelteKit has undone the cancelled one', () => {
    const go = vi.spyOn(history, 'go').mockImplementation(() => undefined);
    const { ask, hold } = install(() => true);
    ask.mockImplementation((leave) => hold.follow(leave));

    navigate({ type: 'popstate', delta: -1 });
    expect(go).not.toHaveBeenCalled();

    window.dispatchEvent(new PopStateEvent('popstate'));
    return vi.waitFor(() => expect(go).toHaveBeenCalledExactlyOnceWith(-1));
  });

  it('registers its guard for the logout until it is torn down', () => {
    install(() => true);
    expect(hasActiveNavigationGuard()).toBe(true);
    for (const cleanup of cleanups.splice(0)) cleanup();
    expect(hasActiveNavigationGuard()).toBe(false);
  });
});
