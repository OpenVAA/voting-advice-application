import { afterEach, describe, expect, it, vi } from 'vitest';
import { pushOpenDialog, removeOpenDialog } from '#lib/components/modal/openDialogs.ts';
import {
  isInPlaceNavigation,
  isOverlayNavigation,
  startViewTransition,
  staysOnOverlayPage,
  VT_NO_NAMES_CLASS
} from './viewTransition';
import type { NavigationEnd } from './viewTransition';

/**
 * Specification for the overlay exemption that keeps document View Transitions off the results entity drawer.
 *
 * The case that matters is the pair at the top of the table: a navigation with the overlay params on ONE end only. That is what opening and closing the drawer look like, and it is the whole reason the predicate ORs its two ends rather than comparing them — a document VT run across either edge paints every named group above the top-layer dialog, so the page under the drawer is drawn on top of it for the duration and the header flashes over the backdrop (see spike 031).
 *
 * The two `false` rows below are not padding. `entity` without `id` is the shape the leaf `+page.ts` redirects on (307), and `id` without `entity` is the matcher-fallthrough shape; both are ordinary list navigations that SHOULD animate, and a predicate keyed on "either param present" would wrongly suppress the transition on both.
 *
 * ⚠ ASSUMPTION, pinned here but not detectable here: the results entity drawer is the ONLY routed overlay in the application, which is what makes `entity` + `id` a sufficient key for "this navigation opens or closes an overlay". A second routed overlay would force the predicate to generalise — to a route-id allowlist, or to an overlay flag on the route's data — and these rows would keep passing while the new overlay transitioned over its own dialog. This table can hold the assumption still; it cannot notice one being broken.
 */
// Array-of-arrays + %s positional tokens is the repo's house style for table-driven specs, and it dissolves the quoted-object title that an object-shaped table would render.
const CASES: Array<[string, NavigationEnd | null, NavigationEnd | null, boolean]> = [
  [
    'closing the drawer — both params on `from`, none on `to`',
    { params: { entity: 'candidate', id: 'c-1' } },
    { params: {} },
    true
  ],
  [
    'opening the drawer — none on `from`, both on `to`',
    { params: {} },
    { params: { entity: 'candidate', id: 'c-1' } },
    true
  ],
  [
    'only the entity param — the leaf guard 307 shape, not an overlay',
    { params: {} },
    { params: { entity: 'candidate' } },
    false
  ],
  [
    'only the id param — the matcher-fallthrough shape, not an overlay',
    { params: {} },
    { params: { id: 'c-1' } },
    false
  ],
  ['both ends null — a first load, not an overlay', null, null, false]
];

describe('isOverlayNavigation', () => {
  it.each(CASES)('%s → %s', (_label, from, to, expected) => {
    expect(
      isOverlayNavigation(from, to),
      expected
        ? 'a navigation that opens or closes the drawer must be exempted from the document VT, or named groups paint above the top-layer dialog'
        : 'an ordinary list navigation must keep its document VT; suppressing it here would silently remove the results page transition'
    ).toBe(expected);
  });
});

describe('isInPlaceNavigation', () => {
  function end(id: string, href: string) {
    return { route: { id }, params: {}, url: new URL(href, 'http://localhost') };
  }
  const list = end('/admin/questions', '/admin/questions');

  it.each([
    ['another search parameter', list, end('/admin/questions', '/admin/questions?page=2'), true],
    ['another page', list, end('/admin/elections', '/admin/elections'), false],
    ['another path of the same route', list, end('/admin/questions', '/fi/admin/questions'), false],
    ['a first load', null, list, false],
    ['a navigation out of the app', list, null, false]
  ])('%s', (_label, from, to, expected) => {
    expect(isInPlaceNavigation(from, to)).toBe(expected);
  });
});

describe('staysOnOverlayPage', () => {
  const list = { route: { id: '/results' }, params: {} };
  const open = { route: { id: '/results' }, params: { entity: 'candidate', id: 'c-1' } };
  const other = { route: { id: '/questions' }, params: {} };

  it.each([
    ['opening the overlay', list, open, true],
    ['another entity in the overlay', open, { ...open, params: { entity: 'candidate', id: 'c-2' } }, true],
    ['closing the overlay', open, list, true],
    ['another tab of the list', list, list, false],
    ['leaving the page from the overlay', open, other, false],
    ['a first load', null, open, false]
  ])('%s', (_label, from, to, expected) => {
    expect(staysOnOverlayPage(from, to)).toBe(expected);
  });
});

describe('startViewTransition', () => {
  const dialog = document.createElement('dialog');

  afterEach(() => {
    removeOpenDialog(dialog);
    Reflect.deleteProperty(document, 'startViewTransition');
    document.documentElement.classList.remove(VT_NO_NAMES_CLASS);
  });

  function stubTransition(finished: Promise<void>): void {
    const start = vi.fn((callback: () => void) => {
      callback();
      return { finished, ready: finished, updateCallbackDone: Promise.resolve(), skipTransition: vi.fn() };
    });
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
  }

  it('removes the name-strip class when the transition finishes', async () => {
    pushOpenDialog(dialog);
    stubTransition(Promise.resolve());
    startViewTransition(() => undefined);
    expect(document.documentElement.classList.contains(VT_NO_NAMES_CLASS)).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.classList.contains(VT_NO_NAMES_CLASS)).toBe(false);
  });

  it('keeps the names beside a dialog that is not modal, as a drawer in a column', async () => {
    document.body.innerHTML = '<dialog open></dialog>';
    stubTransition(Promise.resolve());
    startViewTransition(() => undefined);
    expect(document.documentElement.classList.contains(VT_NO_NAMES_CLASS)).toBe(false);
    document.body.innerHTML = '';
  });

  it('removes the class without an unhandled rejection when the transition is skipped', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      pushOpenDialog(dialog);
      stubTransition(Promise.reject(new DOMException('Transition was skipped', 'AbortError')));
      startViewTransition(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(document.documentElement.classList.contains(VT_NO_NAMES_CLASS)).toBe(false);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
