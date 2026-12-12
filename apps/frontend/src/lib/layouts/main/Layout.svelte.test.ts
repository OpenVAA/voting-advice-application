/**
 * `Layout.svelte` drawer closing and focus return (WCAG 2.4.3 Focus Order).
 *
 * Opening the navigation drawer moves focus into it (to `#drawerCloseButton`). Closing it hands focus back to the menu button in `Header.svelte` that opened it, so a keyboard user continues from where they left off instead of from the top of the document.
 *
 * While the drawer is open the page behind it is inert, so the keyboard stays in the menu.
 *
 * Every close path `Layout` owns is covered: `LayoutContext.navigation.close()`, which the nav menus' close buttons and links call, the drawer overlay, and the Escape key. Escape is left alone when the drawer is closed, when another handler has already taken the key, and while a modal dialog is open.
 *
 * The component is mounted for real against fake contexts, following `routes/contestant/(protected)/termsOfUseLayout.svelte.test.ts`. The assertion is on `document.activeElement`, because where focus lands is the behaviour under test.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasOpenDialog, pushOpenDialog, removeOpenDialog } from '#lib/components/modal/openDialogs.ts';

/** The layout context's `navigation` object. `Layout` assigns its `closeDrawer` to `close`. */
const navigation: { close?: () => void } = {};

/** The layout context's `video` state. Reactive like the real one, because `Layout` binds `video.player` and `video.mode` to it. */
const video = $state<{ show: boolean; hasContent: boolean; player: unknown; mode: unknown }>({
  show: false,
  hasContent: false,
  player: undefined,
  mode: undefined
});

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    track: () => undefined,
    darkMode: { current: false },
    appType: { current: 'admin' },
    appCustomization: { current: {} },
    appSettings: { header: { background: 'base-200' } },
    getRoute: { current: () => '' },
    openFeedbackModal: { current: () => undefined }
  })
}));

// The header's Log out reads the Admin App's context in the Admin App.
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ logout: async () => undefined })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    pageStyles: { current: { drawer: { background: '' } } },
    navigation,
    navigationSettings: { current: { hide: false } },
    progress: { current: { current: 0 }, max: 1 },
    topBarSettings: { current: { progress: 'hide', actions: {} } },
    video
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

/** jsdom ships no `window.matchMedia`; `svelte/motion` reads it while the header's dependencies load. Same stub as `termsOfUseLayout.svelte.test.ts`. */
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const Layout = (await import('./Layout.svelte')).default;

/** jsdom implements no media playback: `play()` returns `undefined` instead of a promise, and the layout's `Video` chains `.catch()` on it. */
const media = HTMLMediaElement.prototype;
const originalMedia = { play: media.play, pause: media.pause, load: media.load };

beforeAll(() => {
  media.play = () => Promise.resolve();
  media.pause = () => undefined;
  media.load = () => undefined;
});

afterAll(() => {
  media.play = originalMedia.play;
  media.pause = originalMedia.pause;
  media.load = originalMedia.load;
});

/** Stands in for `VoterNav` / `ContestantNav`: the element `openDrawer()` moves focus to. */
const menu = createRawSnippet(() => ({
  render: () => '<nav id="testMenu"><button id="drawerCloseButton" type="button">close</button></nav>'
}));

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;
/** Dialogs a test records in the open-dialog stack, removed again after each test. */
let pushedDialogs: Array<HTMLDialogElement> = [];

beforeEach(() => {
  vi.useFakeTimers();
  delete navigation.close;
  target = document.body.appendChild(document.createElement('div'));
  component = mount(Layout, { target, props: { menuId: 'testMenu', menu } });
  flushSync();
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target.remove();
  for (const dialog of pushedDialogs) removeOpenDialog(dialog);
  pushedDialogs = [];
  vi.useRealTimers();
});

/** Open the drawer from the menu button and let `openDrawer()` move focus into the drawer. */
function openFromMenuButton(): HTMLButtonElement {
  const menuButton = target.querySelector<HTMLButtonElement>('[data-testid="nav-menu-toggle"]')!;
  menuButton.focus();
  menuButton.click();
  flushSync();
  vi.advanceTimersByTime(100);
  expect(document.activeElement?.id).toBe('drawerCloseButton');
  return menuButton;
}

/** A capturing `document` listener standing in for a handler that takes the key first. */
function takeEscape(e: KeyboardEvent): void {
  e.preventDefault();
}

/**
 * Dispatch a bubbling, cancelable Escape keydown on the focused element.
 * @returns The dispatched event.
 */
function pressEscape(): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(event);
  flushSync();
  return event;
}

describe('Layout drawer focus return', () => {
  it('returns focus to the menu button when the drawer is closed through LayoutContext.navigation.close()', async () => {
    const menuButton = openFromMenuButton();
    expect(navigation.close).toBeTypeOf('function');

    navigation.close!();
    await tick();

    expect(document.activeElement).toBe(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
  });

  it('returns focus to the menu button when the drawer is closed by clicking the overlay', async () => {
    const menuButton = openFromMenuButton();

    target.querySelector<HTMLElement>('.drawer-overlay')!.click();
    await tick();

    expect(document.activeElement).toBe(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('Layout drawer modality', () => {
  it('makes the page behind the drawer inert while the drawer is open, and only then', async () => {
    const content = target.querySelector<HTMLElement>('.drawer-content')!;
    expect(content.inert).toBe(false);

    openFromMenuButton();
    expect(content.inert).toBe(true);

    navigation.close!();
    await tick();
    expect(content.inert).toBe(false);
  });
});

describe('Layout drawer Escape', () => {
  it('closes the open drawer on Escape and returns focus to the menu button', async () => {
    const menuButton = openFromMenuButton();

    const event = pressEscape();
    await tick();

    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menuButton);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does nothing on Escape when the drawer is closed', () => {
    const menuButton = target.querySelector<HTMLButtonElement>('[data-testid="nav-menu-toggle"]')!;
    document.body.focus();

    const event = pressEscape();

    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves the drawer open when another handler has already taken the Escape', () => {
    const menuButton = openFromMenuButton();
    document.addEventListener('keydown', takeEscape, { capture: true });

    try {
      pressEscape();
    } finally {
      document.removeEventListener('keydown', takeEscape, { capture: true });
    }

    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
  });

  it('leaves the drawer open on Escape while a modal dialog is open, and closes it once the dialog is gone', async () => {
    const menuButton = openFromMenuButton();
    const dialog = document.createElement('dialog');
    pushOpenDialog(dialog);
    pushedDialogs.push(dialog);

    pressEscape();
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');

    removeOpenDialog(dialog);
    pressEscape();
    await tick();
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menuButton);
  });
});

describe('Layout header', () => {
  it('paints the top bar in the base shade the settings name, and carries no image', () => {
    const header = target.querySelector('header')!;
    const bar = target.querySelector<HTMLElement>('[data-testid="nav-menu-toggle"]')!.parentElement!;
    expect(bar.classList.contains('bg-base-200')).toBe(true);
    expect(header.querySelector('img')).toBeNull();
  });
});

describe('hasOpenDialog', () => {
  it('is false on an empty stack and true once a dialog is recorded', () => {
    expect(hasOpenDialog()).toBe(false);
    const dialog = document.createElement('dialog');
    pushOpenDialog(dialog);
    pushedDialogs.push(dialog);
    expect(hasOpenDialog()).toBe(true);
  });
});
