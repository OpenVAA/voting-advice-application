/**
 * The Admin App's home page, mounted against a fake app context and a fake `page`: it links to every feature page of the project, in groups with headings, and leaves out those of a feature the protected load answers as disabled or that need a permission the admin lacks. It offers the setup wizard while the project can be set up with it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_FEATURE_PAGES } from '#lib/admin/features.ts';
import type { GrantPermission } from '@openvaa/app-shared';

const fake = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));

vi.mock('$app/state', () => ({ page: fake }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    getRoute: { current: (route: string | { route: string }) => `/${typeof route === 'string' ? route : route.route}` }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ setRouteTitle: () => undefined })
}));

const { default: Page } = await import('./+page.svelte');

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

/**
 * Mount the page and read its links.
 * @param data - The page data.
 * @returns The `href` of each link, in order.
 */
function linksWith(data: Record<string, unknown>): Array<string | null> {
  fake.data = data;
  component = mount(Page, { target: document.body });
  flushSync();
  return [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
}

/** The pages Home lists. */
const LISTED = ADMIN_FEATURE_PAGES.filter(({ unlisted }) => !unlisted);
/** The link below the groups. */
const OWN = '/AdminAppSecondFactor';

describe('the Admin App home page', () => {
  it.each([{}, { disabledFeatures: [] }, { permissions: null }])(
    'links to every feature page with the data %j',
    (data) => {
      expect(linksWith(data)).toEqual([...LISTED.map(({ route }) => `/${route}`), OWN]);
    }
  );

  it('leaves out the pages of a disabled feature', () => {
    const expected = LISTED.filter(({ feature }) => feature !== 'llm');
    expect(linksWith({ disabledFeatures: ['llm'] })).toEqual([...expected.map(({ route }) => `/${route}`), OWN]);
  });

  it("lists a project editor's pages in their groups, without those that need another permission", () => {
    const permissions: Array<GrantPermission> = ['project.edit_questions', 'project.edit_entities'];
    const links = linksWith({ permissions });
    const expected = LISTED.filter(({ permission }) => permissions.includes(permission));
    expect(links).toEqual([...expected.map(({ route }) => `/${route}`), OWN]);
    expect(links).not.toContain('/AdminAppSettings');
    expect([...document.querySelectorAll('h2')].map((h2) => h2.textContent)).toEqual([
      'adminApp.common.groups.support',
      'adminApp.common.groups.contestants',
      'adminApp.common.groups.content',
      'adminApp.common.groups.tools'
    ]);
  });

  it.each([
    ['new', 'adminApp.setup.title'],
    ['again', 'adminApp.setup.done.change']
  ])('offers the setup wizard first while the project is %s to it', (setupState, text) => {
    expect(linksWith({ setupState })[0]).toBe('/AdminAppSetup');
    expect(document.querySelector('a')!.textContent).toContain(text);
  });

  it.each([
    [['project.edit_app_settings'], 'A'],
    [null, 'A'],
    [['project.edit_entities'], 'SPAN']
  ])('says who the apps are open to, as a link to the setting for who may change it (%j)', (permissions, tag) => {
    const links = linksWith({ projectAccess: 'contestants', permissions });
    const badge = document.querySelector('[data-testid="admin-home-access"]')!;
    expect(badge.tagName).toBe(tag);
    expect(badge.textContent).toContain('adminApp.common.access.contestants');
    expect(links.includes('/AdminAppSettingsGroup')).toBe(tag === 'A');
  });

  it('shows no access when it could not be read', () => {
    linksWith({ projectAccess: null });
    expect(document.querySelector('[data-testid="admin-home-access"]')).toBeNull();
  });

  it('does not offer the setup wizard for a project with content of its own', () => {
    expect(linksWith({ setupState: 'closed' })).not.toContain('/AdminAppSetup');
  });
});
