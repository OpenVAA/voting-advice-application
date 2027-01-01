/**
 * `DrawerHost.svelte` timing: focus enters the dialog only while it still shows the payload it opened with, the close waits out the CSS animation unless the user prefers reduced motion or the close is instant — regardless of View Transitions support — and a drawer closed within its first two frames keeps its closed-state styles, so its next open slides up again. User dismissal calls the payload's `onDismiss` once per open: Escape, the backdrop and the close button do nothing while the drawer is closing. An Escape the drawer takes has its default action cancelled, so the browser's own Escape handling closes no other dialog, and the drawer takes an Escape only while it is the topmost open modal: a `Modal` opened above it takes the key first, and one under it is left open, and the definition of a term in the drawer takes it before the drawer does; tests/tests/specs/voter/voter-prefs-tracking.spec.ts drives the consent prompt open under a drawer in a browser.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#lib/components/button/index.ts';
import { Term } from '#lib/components/term/index.ts';
import { DELAY } from '#lib/utils/timing.ts';
import { drawerHost } from './drawerHostState.svelte';
import { polyfillDialogs, pressEscape as pressPlatformEscape } from '../dialogPlatform.testUtils';
import type { DrawerShape } from './drawerHostState.svelte';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const DrawerHost = (await import('./DrawerHost.svelte')).default;
const Modal = (await import('../Modal.svelte')).default;

let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

let host: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  stubReducedMotion(false);
});

let modalTeardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of modalTeardown.reverse()) fn();
  modalTeardown = [];
  drawerHost.close();
  drawerHost.hasRoom = false;
  flushSync();
  if (host) unmount(host);
  host = undefined;
  target?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function stubReducedMotion(reduce: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)'
  }));
}

function mountHost(): HTMLDialogElement {
  target = document.body.appendChild(document.createElement('div'));
  host = mount(DrawerHost, { target });
  flushSync();
  return target.querySelector('dialog')!;
}

function openPayload(): void {
  drawerHost.open({
    key: 'test',
    title: () => 'Test drawer',
    component: Button,
    props: () => ({ text: 'Inside', 'data-testid': 'inside' })
  });
  flushSync();
}

describe('DrawerHost', () => {
  it('moves focus into the payload after the open delay', () => {
    const dialog = mountHost();
    openPayload();
    expect(dialog.open).toBe(true);
    vi.advanceTimersByTime(DELAY.sm);
    expect(document.activeElement).toBe(dialog.querySelector('[data-testid="inside"]'));
  });

  it('does not move focus into a drawer dismissed before the open delay elapsed', () => {
    const outside = document.body.appendChild(document.createElement('button'));
    outside.focus();
    const dialog = mountHost();
    openPayload();
    drawerHost.close();
    flushSync();
    vi.advanceTimersByTime(DELAY.sm + DELAY.xs);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('waits out the close animation even where View Transitions are unsupported', () => {
    expect('startViewTransition' in document).toBe(false);
    const dialog = mountHost();
    openPayload();
    drawerHost.close();
    flushSync();
    expect(dialog.open).toBe(true);
    vi.advanceTimersByTime(DELAY.xs);
    expect(dialog.open).toBe(false);
  });

  it('closes at once under reduced motion', () => {
    stubReducedMotion(true);
    const dialog = mountHost();
    openPayload();
    drawerHost.close();
    flushSync();
    expect(dialog.open).toBe(false);
  });

  it('closes at once when asked to, and animates the close after a reopening', () => {
    const dialog = mountHost();
    openPayload();
    drawerHost.close('test', { instant: true });
    flushSync();
    expect(dialog.open).toBe(false);

    openPayload();
    expect(dialog.open).toBe(true);
    drawerHost.close('test');
    flushSync();
    expect(dialog.open).toBe(true);
    vi.advanceTimersByTime(DELAY.xs);
    expect(dialog.open).toBe(false);
  });

  it('closes at once when the opener’s effect teardown closes the drawer again before the host reacts', () => {
    let isOpen = $state(false);
    const stopOpener = $effect.root(() => {
      $effect(() => {
        if (!isOpen) return;
        openPayload();
        return () => drawerHost.close('test');
      });
    });
    const dialog = mountHost();
    isOpen = true;
    flushSync();
    expect(dialog.open).toBe(true);

    // The opener's state changes first, so its teardown runs before the host's effect, as in a page.
    isOpen = false;
    drawerHost.close('test', { instant: true });
    flushSync();
    expect(dialog.open).toBe(false);
    stopOpener();
  });

  it('stays in the closed-state styles when closed within its first two frames', () => {
    const dialog = mountHost();
    openPayload();
    drawerHost.close();
    flushSync();
    advanceTwoFrames();
    const panel = dialog.querySelector('.transition-transform')!;
    expect(panel.classList.contains('translate-y-full')).toBe(true);
    expect(panel.classList.contains('translate-y-0')).toBe(false);
    expect(dialog.classList.contains('backdrop:opacity-0')).toBe(true);
    vi.advanceTimersByTime(DELAY.xs);
    expect(dialog.open).toBe(false);
  });

  it('starts a reopen from the closed-state styles after a close within its first two frames', () => {
    const dialog = mountHost();
    openPayload();
    drawerHost.close();
    flushSync();
    advanceTwoFrames();
    vi.advanceTimersByTime(DELAY.xs);
    openPayload();
    const panel = dialog.querySelector('.transition-transform')!;
    expect(panel.classList.contains('translate-y-full')).toBe(true);
    advanceTwoFrames();
    expect(panel.classList.contains('translate-y-0')).toBe(true);
    expect(dialog.classList.contains('backdrop:opacity-60')).toBe(true);
  });

  it('calls onDismiss once, not again while the drawer is closing', () => {
    const dialog = mountHost();
    const onDismiss = openRoutedPayload();
    dismissWhileClosing(dialog, onDismiss);
  });

  it('is dismissable again after a reopen that reuses the key', () => {
    const dialog = mountHost();
    const onDismiss = openRoutedPayload();
    dismissWhileClosing(dialog, onDismiss);
    openRoutedPayload(onDismiss);
    pressEscape();
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it('cancels the default action of an Escape it takes, so the browser closes no other dialog', () => {
    mountHost();
    const onDismiss = openRoutedPayload();
    const keydown = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(keydown);
    flushSync();
    expect(keydown.defaultPrevented, 'the Escape should have its default action cancelled').toBe(true);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('leaves an Escape to the definition of a term shown in it, and takes the next one', () => {
    const dialog = mountHost();
    drawerHost.open({
      key: 'term',
      title: () => 'Term drawer',
      component: Term,
      props: () => ({
        definition: 'An ordered rating scale',
        children: createRawSnippet(() => ({ render: () => '<b>Likert</b>' }))
      })
    });
    flushSync();
    function definition(): Element | null {
      return dialog.querySelector('[role="tooltip"]');
    }
    dialog.querySelector<HTMLElement>('[data-testid="voter-questions-term-trigger"]')!.focus();
    flushSync();
    expect(definition()).not.toBeNull();

    pressPlatformEscape();
    vi.advanceTimersByTime(DELAY.xs);
    expect(definition()).toBeNull();
    expect(dialog.open).toBe(true);

    pressPlatformEscape();
    vi.advanceTimersByTime(DELAY.xs);
    expect(dialog.open).toBe(false);
  });
});

describe('DrawerHost — a payload over another', () => {
  /** Opens the two payloads, with focus on the lower one's button, and lets both slide in. */
  function openBoth(): { dialog: HTMLDialogElement; lower: HTMLElement } {
    const dialog = mountHost();
    openPayload();
    advanceTwoFrames();
    vi.advanceTimersByTime(DELAY.sm);
    const lower = dialog.querySelector<HTMLElement>('[data-testid="inside"]')!;
    lower.focus();
    drawerHost.open({
      key: 'upper',
      title: () => 'Upper drawer',
      component: Button,
      props: () => ({ text: 'Above', 'data-testid': 'above' }),
      over: true
    });
    flushSync();
    advanceTwoFrames();
    vi.advanceTimersByTime(DELAY.sm);
    return { dialog, lower };
  }

  /** Whether an element is in an inert part of the drawer. jsdom does not reflect the property to an attribute. */
  function isInert(element: HTMLElement | null): boolean {
    return !!element && (element.inert || isInert(element.parentElement));
  }

  function above(dialog: HTMLDialogElement): HTMLElement | null {
    return dialog.querySelector('[data-testid="above"]');
  }

  it('keeps the lower one mounted and inert, and moves focus and the name to the upper one', () => {
    const { dialog, lower } = openBoth();
    expect(dialog.querySelector('[data-testid="inside"]')).toBe(lower);
    expect(isInert(lower)).toBe(true);
    expect(isInert(above(dialog))).toBe(false);
    expect(document.activeElement).toBe(above(dialog));
    expect(dialog.getAttribute('aria-label')).toBe('Upper drawer');
  });

  it.each([
    ['Escape', () => pressEscape()],
    [
      'the backdrop',
      (dialog: HTMLDialogElement) => dialog.querySelector<HTMLElement>('button[tabindex="-1"]')!.click()
    ],
    ['the close button', (dialog: HTMLDialogElement) => [...dialog.querySelectorAll('button')].at(-1)!.click()]
  ] as const)('closes only the upper one on %s, and gives focus back', async (_, dismissIn) => {
    const { dialog, lower } = openBoth();
    dismissIn(dialog);
    flushSync();
    expect(above(dialog)).not.toBeNull();
    vi.advanceTimersByTime(DELAY.xs);
    flushSync();
    expect(above(dialog)).toBeNull();
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('[data-testid="inside"]')).toBe(lower);
    expect(isInert(lower)).toBe(false);
    await vi.waitFor(() => expect(document.activeElement).toBe(lower));
    pressEscape();
    vi.advanceTimersByTime(DELAY.xs);
    expect(dialog.open).toBe(false);
  });

  it('opens a third over the second, and gives focus back level by level', async () => {
    const { dialog, lower } = openBoth();
    drawerHost.open({
      key: 'third',
      title: () => 'Third drawer',
      component: Button,
      props: () => ({ text: 'On top', 'data-testid': 'on-top' }),
      over: true
    });
    flushSync();
    advanceTwoFrames();
    vi.advanceTimersByTime(DELAY.sm);
    expect(document.activeElement).toBe(dialog.querySelector('[data-testid="on-top"]'));
    for (const below of [above(dialog), lower]) {
      expect(isInert(below)).toBe(true);
      pressEscape();
      vi.advanceTimersByTime(DELAY.xs);
      flushSync();
      await vi.waitFor(() => expect(document.activeElement).toBe(below));
      expect(isInert(below)).toBe(false);
    }
  });

  it('closes both when the lower one is closed', () => {
    const { dialog } = openBoth();
    drawerHost.close('test');
    flushSync();
    vi.advanceTimersByTime(DELAY.xs);
    expect(dialog.open).toBe(false);
    openPayload();
    expect(above(dialog)).toBeNull();
  });
});

describe('DrawerHost — the shape of a payload', () => {
  it('leaves the page unshaded at the size of the content, and follows a drag', () => {
    let shape = $state<DrawerShape>({ size: 'content' });
    const dialog = mountHost();
    drawerHost.open({
      key: 'shaped',
      title: () => 'Shaped drawer',
      component: Button,
      props: () => ({ text: 'Inside' }),
      shape: () => shape
    });
    flushSync();
    advanceTwoFrames();
    const panel = dialog.querySelector<HTMLElement>('.bg-base-100')!;
    expect(panel.classList.contains('translate-y-0')).toBe(true);
    expect(dialog.classList.contains('backdrop:opacity-60')).toBe(false);

    shape = { size: 'full', offset: 40 };
    flushSync();
    expect(panel.style.getPropertyValue('--offset')).toBe('40px');
    expect(panel.classList.contains('transition-transform')).toBe(false);
    expect(dialog.classList.contains('backdrop:opacity-60')).toBe(true);
  });
});

describe('DrawerHost — in a column beside the page', () => {
  let opener: HTMLButtonElement;

  beforeEach(() => {
    stubReducedMotion(true);
    vi.stubGlobal('scrollTo', vi.fn());
    drawerHost.hasRoom = true;
    opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
  });

  afterEach(() => opener.remove());

  it('is no modal, takes the focus itself and gives it back when it closes', () => {
    const dialog = mountHost();
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const onDismiss = openRoutedPayload();
    expect(dialog.open).toBe(true);
    expect(showModal).not.toHaveBeenCalled();
    expect(dialog.hasAttribute('aria-modal')).toBe(false);
    expect(dialog.getAttribute('aria-label')).toBe('Routed drawer');
    expect(document.activeElement).toBe(dialog);

    pressEscape();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    showModal.mockRestore();
  });

  it('is dismissed by an Escape on the page beside it, but not by one that belongs to a modal', () => {
    mountHost();
    const onDismiss = openRoutedPayload();
    const { modalDialog } = mountOpenModal();
    pressPlatformEscape();
    expect(modalDialog.hasAttribute('open')).toBe(false);
    expect(onDismiss).not.toHaveBeenCalled();
    opener.focus();
    pressPlatformEscape();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows a payload over another with a way back to it', async () => {
    const dialog = mountHost();
    openPayload();
    const lower = dialog.querySelector<HTMLElement>('[data-testid="inside"]')!;
    lower.focus();
    drawerHost.open({
      key: 'upper',
      title: () => 'Upper',
      component: Button,
      props: () => ({ text: 'Up' }),
      over: true
    });
    flushSync();
    expect(dialog.getAttribute('aria-label')).toBe('Upper');
    expect(lower.isConnected).toBe(true);
    const back = [...dialog.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'common.back')!;
    back.click();
    flushSync();
    expect(dialog.getAttribute('aria-label')).not.toBe('Upper');
    await vi.waitFor(() => expect(document.activeElement).toBe(lower));
  });

  it('shows the title once the content is scrolled, until another payload takes its place', () => {
    const dialog = mountHost();
    openPayload();
    function title(): Element | null {
      return dialog.querySelector('span[aria-hidden="true"].font-bold');
    }
    const scroller = dialog.querySelector<HTMLElement>('.overflow-y-auto')!;
    expect(title()).toBeNull();
    scroller.scrollTop = 100;
    scroller.dispatchEvent(new Event('scroll'));
    flushSync();
    expect(title()?.textContent).toBe('Test drawer');
    openRoutedPayload();
    expect(title()).toBeNull();
  });

  it('becomes a drawer and a column again with its content mounted and the focus kept', () => {
    const dialog = mountHost();
    openPayload();
    const inside = dialog.querySelector<HTMLElement>('[data-testid="inside"]')!;
    inside.focus();
    drawerHost.hasRoom = false;
    flushSync();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.querySelector('[data-testid="inside"]')).toBe(inside);
    expect(document.activeElement).toBe(inside);
    drawerHost.hasRoom = true;
    flushSync();
    expect(dialog.hasAttribute('aria-modal')).toBe(false);
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(inside);
  });

  it('leaves what belongs to the other side to the host there', () => {
    const dialog = mountHost();
    drawerHost.open({
      key: 'start',
      title: () => 'Start',
      component: Button,
      props: () => ({ text: 'A' }),
      side: 'start'
    });
    flushSync();
    expect(dialog.open).toBe(false);
  });
});

describe('DrawerHost — beside a Modal', () => {
  it('leaves an Escape to a modal opened above the drawer, and takes the next one', () => {
    const dialog = mountHost();
    const onDismiss = openRoutedPayload();
    const { modalDialog, onClose } = mountOpenModal();

    pressPlatformEscape();

    expect(modalDialog.hasAttribute('open'), 'the modal should be closed').toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDismiss, 'the drawer should not have been dismissed').not.toHaveBeenCalled();
    expect(dialog.open, 'the drawer should still be open').toBe(true);

    pressPlatformEscape();

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('takes an Escape when it opens above a modal, and leaves the modal open', () => {
    const { modalDialog, onClose } = mountOpenModal();
    mountHost();
    const onDismiss = openRoutedPayload();

    pressPlatformEscape();

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(modalDialog.hasAttribute('open'), 'the modal should still be open').toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });
});

/** Mounts a `Modal` outside the drawer, opens it and returns its dialog and `onClose`. */
function mountOpenModal(): { modalDialog: HTMLDialogElement; onClose: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn();
  const modalTarget = document.body.appendChild(document.createElement('div'));
  const children = createRawSnippet(() => ({ render: () => '<p>Modal content</p>' }));
  const modal = mount(Modal, { target: modalTarget, props: { title: 'The modal', onClose, children } });
  flushSync();
  modalTeardown.push(() => {
    unmount(modal);
    modalTarget.remove();
  });
  modal.openModal();
  flushSync();
  const modalDialog = modalTarget.querySelector('dialog')!;
  expect(modalDialog.hasAttribute('open'), 'the modal should be open').toBe(true);
  return { modalDialog, onClose };
}

function advanceTwoFrames(): void {
  vi.advanceTimersToNextFrame();
  vi.advanceTimersToNextFrame();
  flushSync();
}

/** Opens a payload shaped like a routed opener's: its dismissal closes the host, as the opener's unmount would. */
function openRoutedPayload(onDismiss = vi.fn(() => drawerHost.close('routed'))): typeof onDismiss {
  drawerHost.open({
    key: 'routed',
    title: () => 'Routed drawer',
    component: Button,
    props: () => ({ text: 'Inside' }),
    onDismiss
  });
  flushSync();
  return onDismiss;
}

function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  flushSync();
}

/** Dismisses once, then tries every user dismissal path again during the close animation, and lets the close complete. */
function dismissWhileClosing(dialog: HTMLDialogElement, onDismiss: ReturnType<typeof vi.fn>): void {
  pressEscape();
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(dialog.open).toBe(true);
  pressEscape();
  dialog.querySelector<HTMLButtonElement>('button[tabindex="-1"]')!.click();
  const buttons = dialog.querySelectorAll('button');
  buttons[buttons.length - 1].click();
  flushSync();
  expect(onDismiss).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(DELAY.xs);
  expect(dialog.open).toBe(false);
}
