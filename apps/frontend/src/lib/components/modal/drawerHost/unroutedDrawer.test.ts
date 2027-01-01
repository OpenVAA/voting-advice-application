/**
 * `unroutedDrawer`: opens and closes one opener's drawer by its own key, and closes it on navigation and with the opener.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

const callbacks = vi.hoisted(() => ({
  beforeNavigate: undefined as (() => void) | undefined,
  destroy: undefined as (() => void) | undefined
}));
vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (callback: () => void) => (callbacks.beforeNavigate = callback),
  afterNavigate: () => undefined
}));
vi.mock('svelte', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  onDestroy: (callback: () => void) => (callbacks.destroy = callback)
}));

const { drawerHost } = await import('./drawerHostState.svelte');
const { unroutedDrawer } = await import('./unroutedDrawer');

const payload = { title: () => 'Info', component: (() => ({})) as unknown as Component, props: () => ({}) };

let unregister: () => void;

beforeEach(() => {
  drawerHost.hasRoom = false;
  unregister = drawerHost.register();
});

afterEach(() => unregister());

describe('unroutedDrawer', () => {
  it('opens the payload under a key of its own, and closes only that', () => {
    const first = unroutedDrawer('info');
    const second = unroutedDrawer('info');
    first.open(payload);
    expect(drawerHost.current).toMatchObject({ title: payload.title });
    expect(drawerHost.current?.key).toMatch(/^info-/);

    second.close();
    expect(drawerHost.current).not.toBeNull();
    first.close();
    expect(drawerHost.current).toBeNull();
    expect(drawerHost.instant).toBe(false);
  });

  it('closes at once on a navigation', () => {
    unroutedDrawer('info').open(payload);
    callbacks.beforeNavigate!();
    expect(drawerHost.current).toBeNull();
    expect(drawerHost.instant).toBe(true);
  });

  it('closes with the component that opened it', () => {
    unroutedDrawer('info').open(payload);
    callbacks.destroy!();
    expect(drawerHost.current).toBeNull();
  });
});
