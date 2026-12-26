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
  getAppContext: () => ({ t: (key: string) => key, getRoute: { current: (route: string) => `/${route}` } })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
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

describe('the Admin App home page', () => {
  it.each([{}, { disabledFeatures: [] }, { permissions: null }])(
    'links to every feature page with the data %j',
    (data) => {
      expect(linksWith(data)).toEqual(ADMIN_FEATURE_PAGES.map(({ route }) => `/${route}`));
    }
  );

  it('leaves out the pages of a disabled feature', () => {
    const expected = ADMIN_FEATURE_PAGES.filter(({ feature }) => feature !== 'llm');
    expect(linksWith({ disabledFeatures: ['llm'] })).toEqual(expected.map(({ route }) => `/${route}`));
  });

  it("lists a project editor's pages in their groups, without those that need another permission", () => {
    const permissions: Array<GrantPermission> = ['project.edit_questions', 'project.edit_entities'];
    const links = linksWith({ permissions });
    const expected = ADMIN_FEATURE_PAGES.filter(({ permission }) => permissions.includes(permission));
    expect(links).toEqual(expected.map(({ route }) => `/${route}`));
    expect(links).not.toContain('/AdminAppSettings');
    expect([...document.querySelectorAll('h2')].map((h2) => h2.textContent)).toEqual([
      'adminApp.common.groups.people',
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

  it('does not offer the setup wizard for a project with content of its own', () => {
    expect(linksWith({ setupState: 'closed' })).not.toContain('/AdminAppSetup');
  });
});
