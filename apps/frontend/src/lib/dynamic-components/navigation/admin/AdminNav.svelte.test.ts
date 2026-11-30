/**
 * The Admin App's navigation menu, mounted for real against a fake context.
 *
 * What this file holds:
 *
 * 1. **Signed in**, the menu holds the Admin App's tools and the Privacy item, which links to the Admin App's privacy page, and no login item.
 * 2. **Signed out**, the menu holds the login item and the Privacy item, and none of the tools.
 *
 * The fake context builds routes with the real `buildRoute`, as the context's `getRoute` does. The assertions are on the DOM rather than on component state: what matters is what the user is shown.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRoute } from '$lib/routes';

/** What the fake context answers with. Each case sets it before it mounts the menu. */
const state = vi.hoisted(() => ({ isAuthenticated: false }));

vi.mock('$lib/contexts/admin', async () => {
  const { buildRoute: build } = await import('$lib/routes');
  return {
    getAdminContext: () => ({
      t: (key: string) => key,
      getRoute: { current: build },
      get isAuthenticated() {
        return state.isAuthenticated;
      }
    })
  };
});

vi.mock('$lib/contexts/layout', () => ({
  getLayoutContext: () => ({ navigation: { close: () => undefined } })
}));

// One locale, so the menu renders no language selection.
vi.mock('$lib/contexts/app', () => ({
  getAppContext: () => ({ t: (key: string) => key, locales: { current: ['en'] }, locale: 'en' })
}));

const AdminNav = (await import('./AdminNav.svelte')).default;

const PRIVACY_PAGE = buildRoute({ route: 'AdminAppPrivacy' });
const LOGIN_PAGE = buildRoute({ route: 'AdminAppLogin' });
const JOBS_PAGE = buildRoute({ route: 'AdminAppJobs' });

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the menu signed in or signed out and return the element it is mounted in. */
function render(isAuthenticated: boolean): HTMLElement {
  state.isAuthenticated = isAuthenticated;
  const target = document.createElement('div');
  document.body.appendChild(target);
  const menu = mount(AdminNav, { target, props: {} });
  flushSync();
  teardown.push(() => {
    unmount(menu);
    target.remove();
  });
  return target;
}

/** The link targets of the menu, in its order. */
function linksOf(target: HTMLElement): Array<string | null> {
  return [...target.querySelectorAll('a')].map((item) => item.getAttribute('href'));
}

/** The menu's privacy item: a menu item, found by its link target. */
function privacyItem(target: HTMLElement): HTMLAnchorElement | null {
  return target.querySelector<HTMLAnchorElement>(`a[data-testid="nav-menu-item"][href="${PRIVACY_PAGE}"]`);
}

describe('AdminNav — signed in', () => {
  it('holds the tools and a Privacy item that links to the Admin privacy page, and no login item', () => {
    const target = render(true);
    const links = linksOf(target);
    expect(links).toContain(JOBS_PAGE);
    expect(links).toContain(PRIVACY_PAGE);
    expect(links).not.toContain(LOGIN_PAGE);
    expect(privacyItem(target)?.getAttribute('href')).toBe(PRIVACY_PAGE);
    expect(privacyItem(target)?.textContent).toContain('privacy.notice.page.title');
  });
});

describe('AdminNav — signed out', () => {
  it('holds the login item and a Privacy item that links to the Admin privacy page, and none of the tools', () => {
    const target = render(false);
    const links = linksOf(target);
    expect(links).toContain(LOGIN_PAGE);
    expect(links).toContain(PRIVACY_PAGE);
    expect(links).not.toContain(JOBS_PAGE);
    expect(privacyItem(target)?.getAttribute('href')).toBe(PRIVACY_PAGE);
    expect(privacyItem(target)?.textContent).toContain('privacy.notice.page.title');
  });
});
