/**
 * The host-registration contract that lets each app mount its own `DrawerHost` against the one module-level state.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrawerPayload } from './drawerHostState.svelte';

const warn = vi.hoisted(() => vi.fn());
vi.mock('@openvaa/app-shared', () => ({ log: { warn, error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock('$app/env', () => ({ browser: true }));

const { drawerHost } = await import('./drawerHostState.svelte');

function Stub(_internals: unknown, _props: { label: string }): Record<string, never> {
  return {};
}

function payload(key: string): DrawerPayload<{ label: string }> {
  return { key, title: () => key, component: Stub, props: () => ({ label: key }) };
}

let unregister: Array<() => void> = [];

beforeEach(() => warn.mockClear());
afterEach(() => {
  for (const u of unregister) u();
  unregister = [];
  drawerHost.close();
  drawerHost.hasRoom = false;
});

describe('drawerHost', () => {
  it('reports an open made where no host is mounted, and still records the payload', () => {
    drawerHost.open(payload('orphan'));
    expect(warn).toHaveBeenCalledOnce();
    expect(drawerHost.current?.key).toBe('orphan');
  });

  it('opens silently once a host is registered, and unregistering the last host clears the payload', () => {
    unregister.push(drawerHost.register());
    drawerHost.open(payload('a'));
    expect(warn).not.toHaveBeenCalled();
    unregister.pop()!();
    expect(drawerHost.current).toBeNull();
  });

  it('reports a second concurrent host, and keeps the payload until the last host unregisters', () => {
    const first = drawerHost.register();
    const second = drawerHost.register();
    expect(warn).toHaveBeenCalledOnce();
    drawerHost.open(payload('b'));
    first();
    expect(drawerHost.current?.key).toBe('b');
    second();
    expect(drawerHost.current).toBeNull();
  });

  it('close(key) only closes the payload it names', () => {
    unregister.push(drawerHost.register());
    drawerHost.open(payload('c'));
    drawerHost.close('other');
    expect(drawerHost.current?.key).toBe('c');
    drawerHost.close('c');
    expect(drawerHost.current).toBeNull();
  });

  it('opens a payload over another, and closes back to it', () => {
    unregister.push(drawerHost.register());
    drawerHost.open(payload('lower'));
    drawerHost.open({ ...payload('upper'), over: true });
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['lower', 'upper']);
    drawerHost.close('upper');
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['lower']);
  });

  it('closes the upper payload with the lower one, and replaces both with one that is not over them', () => {
    unregister.push(drawerHost.register());
    drawerHost.open(payload('lower'));
    drawerHost.open({ ...payload('upper'), over: true });
    drawerHost.open(payload('other'));
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['other']);
    drawerHost.open({ ...payload('upper'), over: true });
    drawerHost.close('other');
    expect(drawerHost.current).toBeNull();
  });

  it('opens an `over` payload alone when nothing is open, and any number over one another', () => {
    unregister.push(drawerHost.register());
    for (const key of ['a', 'b', 'c']) drawerHost.open({ ...payload(key), over: true });
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['a', 'b', 'c']);
    drawerHost.close('b');
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['a']);
  });

  it('opens a payload that is already open in its place, without those that were over it', () => {
    unregister.push(drawerHost.register());
    for (const key of ['a', 'b', 'c', 'b']) drawerHost.open({ ...payload(key), over: true });
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['a', 'b']);
  });

  it('takes one host at each side, and warns of an open at a side without one', () => {
    unregister.push(drawerHost.register('end'));
    unregister.push(drawerHost.register('start'));
    drawerHost.open({ ...payload('answers'), side: 'start' });
    expect(warn).not.toHaveBeenCalled();
    expect(drawerHost.side).toBe('start');
    unregister.pop()!();
    drawerHost.open({ ...payload('answers'), side: 'start' });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('dismisses what a payload takes the place of, also one opened over it at another side', () => {
    unregister.push(drawerHost.register('end'), drawerHost.register('start'));
    const onDismiss = vi.fn();
    drawerHost.open({ ...payload('entity'), onDismiss });
    drawerHost.open({ ...payload('filters'), over: true, side: 'end' });
    expect(onDismiss).not.toHaveBeenCalled();
    drawerHost.open({ ...payload('answers'), over: true, side: 'start' });
    expect(drawerHost.levels.map(({ key }) => key)).toEqual(['answers']);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('has a column only while something is open and there is room for it', () => {
    unregister.push(drawerHost.register('start'));
    drawerHost.open({ ...payload('answers'), side: 'start' });
    expect(drawerHost.columnSide).toBeUndefined();
    drawerHost.hasRoom = true;
    expect(drawerHost.columnSide).toBe('start');
    drawerHost.close();
    expect(drawerHost.columnSide).toBeUndefined();
  });

  it('stores the component and re-reads the props getter rather than holding a snapshot', () => {
    unregister.push(drawerHost.register());
    let label = 'first';
    drawerHost.open({ key: 'd', title: () => label, component: Stub, props: () => ({ label }) });
    expect(drawerHost.current?.component).toBe(Stub);
    expect(drawerHost.current?.props()).toEqual({ label: 'first' });
    label = 'second';
    expect(drawerHost.current?.props()).toEqual({ label: 'second' });
  });

  it('rejects a props getter that does not return the component props at compile time', () => {
    unregister.push(drawerHost.register());
    // @ts-expect-error -- the props getter must return the props the component accepts.
    drawerHost.open({ key: 'e', title: () => 'e', component: Stub, props: () => ({ wrong: 1 }) });
    expect(drawerHost.current?.key).toBe('e');
  });
});
