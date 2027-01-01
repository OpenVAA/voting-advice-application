/**
 * `Layout.svelte` navigation menu: a `ModalContainer` dialog, its focus handling (WCAG 2.4.3 Focus Order) and its close paths.
 *
 * Opening the menu shows it as a modal dialog and moves focus into it (to `#drawerCloseButton`). Closing it hands focus back to the menu button in `Header.svelte` that opened it, so a keyboard user continues from where they left off instead of from the top of the document.
 *
 * Every close path is covered: `LayoutContext.navigation.close()`, which the nav menus' close buttons and links call, the dialog's backdrop, and the Escape key. Escape is left alone when the menu is closed, when another handler has already taken the key, and while a modal dialog above the menu is open.
 *
 * `Layout` also hands the project's `video` settings to the player it mounts.
 *
 * The component is mounted for real against fake contexts, following `routes/contestant/(protected)/termsOfUseLayout.svelte.test.ts`, with the `<dialog>` platform of `dialogPlatform.testUtils.ts`. The assertion is on `document.activeElement`, because where focus lands is the behaviour under test.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#lib/components/button/index.ts';
import { polyfillDialogs, pressEscape } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { pushOpenDialog, removeOpenDialog } from '#lib/components/modal/openDialogs.ts';
import { stubMediaPlayback } from '#lib/testing/media.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import { DELAY } from '#lib/utils/timing.ts';
import type { DrawerSide } from '#lib/components/modal/drawerHost/index.ts';

/** The layout context's `navigation` object. `Layout` assigns its `closeMenu` to `close`. */
const navigation: { close?: () => void } = {};

/** The layout context's `video` state. Reactive like the real one, because `Layout` binds `video.player` and `video.mode` to it. */
const video = $state<{ show: boolean; hasContent: boolean; player: unknown; mode: unknown }>({
  show: false,
  hasContent: false,
  player: undefined,
  mode: undefined
});

/** The app context's `appSettings`. A test may change `video` before it mounts its own `Layout`. */
const appSettings = vi.hoisted(() => ({
  header: { background: 'base-200' },
  video: { waitingLoop: true, startMode: 'autoplay' as 'autoplay' | 'click' }
}));

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    track: () => undefined,
    darkMode: false,
    appType: { current: 'admin' },
    appCustomization: { current: {} },
    appSettings,
    getRoute: { current: () => '' },
    openFeedbackModal: { current: () => undefined }
  })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    pageStyles: { current: { drawer: { background: '' }, main: { minWidth: 22, maxWidth: 36 } } },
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

installResizeObserver();

const Layout = (await import('./Layout.svelte')).default;

let restoreMedia: () => void;

let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
  restoreMedia = stubMediaPlayback();
});

afterAll(() => {
  restoreDialogs();
  restoreMedia();
});

/** Stands in for `VoterNav` / `ContestantNav`: the element opening the menu moves focus to. */
const menu = createRawSnippet(() => ({
  render: () => '<nav id="testMenu"><button id="drawerCloseButton" type="button">close</button></nav>'
}));

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;
/** Dialogs a test opens above the menu, removed again after each test. */
let otherDialogs: Array<HTMLDialogElement> = [];

beforeEach(() => {
  vi.useFakeTimers();
  delete navigation.close;
  target = document.body.appendChild(document.createElement('div'));
  component = mount(Layout, { target, props: { menuId: 'testMenu', menu } });
  flushSync();
});

afterEach(() => {
  appSettings.video = { waitingLoop: true, startMode: 'autoplay' };
  if (component) unmount(component);
  component = undefined;
  target.remove();
  for (const dialog of otherDialogs) {
    removeOpenDialog(dialog);
    dialog.remove();
  }
  otherDialogs = [];
  vi.useRealTimers();
});

/** The menu button in the header. */
function menuButton(): HTMLButtonElement {
  return target.querySelector<HTMLButtonElement>('[data-testid="nav-menu-toggle"]')!;
}

/** The dialog that holds the menu. */
function menuDialog(): HTMLDialogElement {
  return document.getElementById('testMenu')!.closest('dialog')!;
}

/** Open the menu from the menu button and let the dialog move focus into it. */
function openFromMenuButton(): HTMLButtonElement {
  const button = menuButton();
  button.focus();
  button.click();
  flushSync();
  vi.advanceTimersByTime(DELAY.sm);
  expect(document.activeElement?.id).toBe('drawerCloseButton');
  return button;
}

/** A capturing `document` listener standing in for a handler that takes the key first. */
function takeEscape(e: KeyboardEvent): void {
  e.preventDefault();
}

/**
 * Show another modal dialog above the menu, as `ModalContainer` does.
 * @returns The dialog.
 */
function openDialogAbove(): HTMLDialogElement {
  const dialog = document.body.appendChild(document.createElement('dialog'));
  dialog.showModal();
  pushOpenDialog(dialog);
  otherDialogs.push(dialog);
  return dialog;
}

describe('Layout menu dialog', () => {
  it('shows the menu in a modal dialog named by its title, open only while the menu is', async () => {
    const dialog = menuDialog();
    expect(dialog.getAttribute('aria-label')).toBe('common.menu');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.open).toBe(false);

    const button = openFromMenuButton();
    expect(dialog.open).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');

    navigation.close!();
    await tick();
    expect(dialog.open).toBe(false);
  });
});

describe('Layout menu focus return', () => {
  it('returns focus to the menu button when the menu is closed through LayoutContext.navigation.close()', async () => {
    const button = openFromMenuButton();
    expect(navigation.close).toBeTypeOf('function');

    navigation.close!();
    await tick();

    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('returns focus to the menu button when the menu is closed by clicking the backdrop', async () => {
    const button = openFromMenuButton();

    menuDialog().querySelector<HTMLButtonElement>('.modal-backdrop button')!.click();
    await tick();

    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves focus where it is when LayoutContext.navigation.close() is called with the menu closed', () => {
    const outside = target.appendChild(document.createElement('button'));
    outside.focus();

    navigation.close!();
    flushSync();

    expect(document.activeElement).toBe(outside);
  });
});

describe('Layout menu Escape', () => {
  it('closes the open menu on Escape and returns focus to the menu button', async () => {
    const button = openFromMenuButton();

    const event = pressEscape();
    await tick();

    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(menuDialog().open).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does nothing on Escape when the menu is closed', () => {
    document.body.focus();

    const event = pressEscape();

    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves the menu open when another handler has already taken the Escape', () => {
    const button = openFromMenuButton();
    document.addEventListener('keydown', takeEscape, { capture: true });

    try {
      pressEscape();
    } finally {
      document.removeEventListener('keydown', takeEscape, { capture: true });
    }

    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(menuDialog().open).toBe(true);
  });

  it('leaves the menu open on Escape while a modal dialog above it is open, and closes it once the dialog is gone', async () => {
    const button = openFromMenuButton();
    const above = openDialogAbove();

    pressEscape();
    expect(above.open).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(menuDialog().open).toBe(true);

    removeOpenDialog(above);
    pressEscape();
    await tick();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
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

describe('Layout video settings', () => {
  it('passes the project’s video start mode to the player: in click mode a loaded video waits for the play button', async () => {
    unmount(component!);
    appSettings.video = { waitingLoop: true, startMode: 'click' };
    component = mount(Layout, { target, props: { menuId: 'testMenu', menu } });
    flushSync();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');

    const player = video.player as { load: (content: Record<string, unknown>) => Promise<boolean> };
    const loaded = player.load({ title: 'Introduction', sources: ['/a.webm'], poster: '/p.jpg' });
    await vi.advanceTimersByTimeAsync(300);
    await expect(loaded).resolves.toBe(true);
    flushSync();

    expect(target.querySelector('[data-testid="video-play-button"]')).not.toBeNull();
    expect(play).not.toHaveBeenCalled();
    play.mockRestore();
  });
});

describe('Layout columns', () => {
  /** Mount the layout again in an app of the given width, open a drawer in it and return its dialog. */
  async function openAt(width: number, { side, drawers = true }: { side: DrawerSide; drawers?: boolean }) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
    unmount(component!);
    component = mount(Layout, { target, props: { menuId: 'testMenu', menu, drawers } });
    flushSync();
    drawerHost.open({ key: 'test', title: () => 'Drawer', component: Button, props: () => ({ text: 'In' }), side });
    flushSync();
    await tick();
    return target.querySelector<HTMLDialogElement>('dialog[aria-label="Drawer"]');
  }

  beforeEach(() => vi.stubGlobal('scrollBy', vi.fn()));

  afterEach(() => {
    drawerHost.close();
    flushSync();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['start', 'end'] as const)('shows a drawer in a column at its side of the page: %s', async (side) => {
    const dialog = (await openAt(900, { side }))!;
    expect(dialog.hasAttribute('aria-modal')).toBe(false);
    const main = target.querySelector('main')!;
    const following = dialog.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(!!following).toBe(side === 'start');
    expect(main.parentElement!.classList.contains('grid')).toBe(true);
    drawerHost.close();
    flushSync();
    await tick();
    await tick();
    expect(main.parentElement!.classList.contains('grid')).toBe(false);
  });

  it('shows it over the page where two columns have no room', async () => {
    const dialog = (await openAt(899, { side: 'end' }))!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(target.querySelector('main')!.parentElement!.classList.contains('grid')).toBe(false);
  });

  it('has no drawers in an app that does not offer them', async () => {
    expect(await openAt(1280, { side: 'end', drawers: false })).toBeNull();
    expect(drawerHost.hasRoom).toBe(false);
  });
});
