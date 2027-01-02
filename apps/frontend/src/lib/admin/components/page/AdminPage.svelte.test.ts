/**
 * `AdminPage.svelte`, mounted against a fake layout context: the title as the page's heading and its registration, the ingress, the content, the link back, the main actions and the secondary ones as buttons and as a menu.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminPageProps } from './AdminPage.type';

/** The titles the page registered with the layout, in order. */
const routeTitles = new Array<string>();

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t: (key: string) => key, getRoute: { current: (route: string) => `/route/${route}` } })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ setRouteTitle: (title: string) => routeTitles.push(title) })
}));

const { AdminPage } = await import('./index');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  routeTitles.length = 0;
});

async function render(props: AdminPageProps): Promise<HTMLElement> {
  const target = document.body.appendChild(document.createElement('main'));
  const component = mount(AdminPage, { target, props });
  flushSync();
  await tick();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** A snippet rendering the given markup. */
function snippet(html: string) {
  return createRawSnippet(() => ({ render: () => html }));
}

describe('AdminPage', () => {
  it('renders the title as the focusable h1 at reading width and registers it as the route title', async () => {
    const target = await render({ title: 'Questions' });
    const heading = target.querySelector('h1')!;
    expect(heading.textContent).toBe('Questions');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(routeTitles).toEqual(['Questions']);
    await expectNoAxeViolations(target);
  });

  it('renders the ingress when given, and no ingress element without it', async () => {
    const without = await render({ title: 'Questions' });
    expect(without.querySelector('[data-testid="admin-page-ingress"]')).toBeNull();

    const target = await render({ title: 'Questions', ingress: snippet('<p>Manage the questions.</p>') });
    const ingress = target.querySelector('[data-testid="admin-page-ingress"]') as HTMLElement;
    expect(ingress.textContent).toBe('Manage the questions.');
    await expectNoAxeViolations(target);
  });

  it('renders the children in the content column', async () => {
    const target = await render({ title: 'Questions', children: snippet('<form data-testid="form"></form>') });
    const content = target.querySelector('[data-testid="admin-page-content"]') as HTMLElement;
    expect(content.querySelector('[data-testid="form"]')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('links back above the title and shows the actions below it', async () => {
    const target = await render({
      title: 'Jane Doe',
      back: { href: '/admin/contestants', label: 'Candidates', testId: 'back' },
      actions: snippet('<button type="button" data-testid="edit">Edit</button>')
    });
    const back = target.querySelector<HTMLAnchorElement>('[data-testid="back"]')!;
    const heading = target.querySelector('h1')!;
    expect(back.getAttribute('href')).toBe('/admin/contestants');
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(target.querySelector('[data-testid="admin-page-actions"] [data-testid="edit"]')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('renders each tool as a button and all of them behind the menu of a narrow page', async () => {
    const onSelect = vi.fn();
    const target = await render({
      title: 'Questions',
      secondaryActions: [
        { label: 'Add category', icon: 'add', showLabel: true, href: '/new', testId: 'add' },
        { label: 'Export', icon: 'download', onSelect, testId: 'export' }
      ]
    });
    expect(target.querySelector('[data-testid="add"]')!.getAttribute('href')).toBe('/new');
    const button = target.querySelector<HTMLButtonElement>('[data-testid="export"]')!;
    expect(button.getAttribute('aria-label')).toBe('Export');
    button.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(target.querySelector('[data-testid="admin-page-secondary-actions"]')!.getAttribute('aria-label')).toBe(
      'adminApp.components.actionMenu.more'
    );
  });

  it('draws the icon it is given before the title, and none for null', async () => {
    const withIcon = await render({ title: 'Questions', icon: 'list' });
    expect(withIcon.querySelector('h1 [data-testid="page-title-icon"]')).not.toBeNull();
    const without = await render({ title: 'Questions', icon: null });
    expect(without.querySelector('h1 svg')).toBeNull();
  });

  it('puts the test id on the outer element', async () => {
    const target = await render({ title: 'Jobs', 'data-testid': 'admin-jobs' } as AdminPageProps);
    const outer = target.firstElementChild as HTMLElement;
    expect(outer.getAttribute('data-testid')).toBe('admin-jobs');
  });

  it('links to Home above a section, to the section above a page below it, and to nothing when told so', async () => {
    const { ROUTE } = await import('#lib/routes/index.ts');
    const state = (await import('$app/state')).page as { route: { id: string | null } };
    const before = state.route;
    state.route = { id: ROUTE.AdminAppQuestions };
    const section = await render({ title: 'Questions' });
    const home = section.querySelector<HTMLAnchorElement>('[data-testid="admin-page-back"]')!;
    expect(home.getAttribute('href')).toBe('/route/AdminAppHome');
    expect(home.textContent).toContain('adminApp.common.home');
    state.route = { id: `${ROUTE.AdminAppQuestions}/new` };
    const below = await render({ title: 'New question' });
    expect(below.querySelector('[data-testid="admin-page-back"]')!.getAttribute('href')).toBe(
      '/route/AdminAppQuestions'
    );
    const none = await render({ title: 'New question', back: null });
    expect(none.querySelector('[data-testid="admin-page-back"]')).toBeNull();
    state.route = before;
  });
});
