/**
 * `Drawer`, mounted for real with its `<dialog>`'s `showModal` and `close` polyfilled: it opens on mount only when `isOpen` is `true`.
 *
 * jsdom has no Web Animations, so `Element.prototype.animate`, which the drawer's `fly` transition calls, is stubbed with an animation that finishes when it is cancelled.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '../dialogPlatform.testUtils';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key })
}));

const Drawer = (await import('./Drawer.svelte')).default;

let restoreDialogs: () => void;
const originalAnimate = Element.prototype.animate;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
  Element.prototype.animate = function () {
    return { onfinish: null, playState: 'finished', cancel() {}, finish() {} } as unknown as Animation;
  };
});

afterAll(() => {
  restoreDialogs();
  Element.prototype.animate = originalAnimate;
});

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const children = createRawSnippet(() => ({ render: () => '<p>Drawer content</p>' }));

/**
 * Mount a drawer and return its dialog.
 * @param isOpen - The drawer's `isOpen` at mount, or `undefined` to leave it at its default.
 */
function mountDrawer(isOpen?: boolean): HTMLDialogElement {
  const target = document.body.appendChild(document.createElement('div'));
  const props = isOpen === undefined ? { title: 'Drawer', children } : { title: 'Drawer', isOpen, children };
  const drawer = mount(Drawer, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(drawer);
    target.remove();
  });
  const dialog = target.querySelector('dialog');
  expect(dialog, 'the dialog should be rendered').not.toBeNull();
  return dialog!;
}

describe('Drawer — on mount', () => {
  it('leaves the dialog closed when `isOpen` is false', () => {
    expect(mountDrawer(false).hasAttribute('open')).toBe(false);
  });

  it('leaves the dialog closed when `isOpen` is left at its default', () => {
    expect(mountDrawer().hasAttribute('open')).toBe(false);
  });

  it('opens the dialog when `isOpen` is true', () => {
    expect(mountDrawer(true).hasAttribute('open')).toBe(true);
  });
});
