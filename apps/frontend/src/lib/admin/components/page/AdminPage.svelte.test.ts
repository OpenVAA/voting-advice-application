/**
 * `AdminPage.svelte`, mounted for real with the real `MainContent` below it against a fake layout context: the title as the page's heading and its registration, the prose ingress at reading width, the content column with no width cap, and the `heading` and `primaryActions` snippets passed through.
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

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: (title: string) => routeTitles.push(title)
  })
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the layouts barrel is imported. The stub answers "no preference".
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
    expect(heading.parentElement!.classList).toContain('max-w-xl');
    expect(routeTitles).toEqual(['Questions']);
    await expectNoAxeViolations(target);
  });

  it('renders the ingress, when given, at reading width and centred, and no ingress element without it', async () => {
    const without = await render({ title: 'Questions' });
    expect(without.querySelector('[data-testid="admin-page-ingress"]')).toBeNull();

    const target = await render({ title: 'Questions', ingress: snippet('<p>Manage the questions.</p>') });
    const ingress = target.querySelector('[data-testid="admin-page-ingress"]') as HTMLElement;
    expect(ingress.textContent).toBe('Manage the questions.');
    for (const cls of ['max-w-xl', 'mx-auto', 'text-center']) expect(ingress.classList).toContain(cls);
    await expectNoAxeViolations(target);
  });

  it('renders the children in a column with no width cap whose children stretch', async () => {
    const target = await render({ title: 'Questions', children: snippet('<form data-testid="form"></form>') });
    const content = target.querySelector('[data-testid="admin-page-content"]') as HTMLElement;
    expect(content.querySelector('[data-testid="form"]')).not.toBeNull();
    expect([...content.classList].some((cls) => cls.startsWith('max-w-'))).toBe(false);
    expect(content.classList).toContain('w-full');
    const column = content.parentElement!;
    expect(column.classList).toContain('!max-w-none');
    expect(column.classList).toContain('!items-stretch');
    await expectNoAxeViolations(target);
  });

  it('passes the heading and the primary actions on, and lifts the width cap of a custom heading', async () => {
    const target = await render({
      title: 'Jane Doe',
      heading: snippet('<h1 data-testid="custom-heading">Jane Doe <button type="button">Edit</button></h1>'),
      primaryActions: snippet('<button type="button" data-testid="primary-action">Start</button>')
    });
    const heading = target.querySelector('[data-testid="custom-heading"]')!;
    expect(target.querySelectorAll('h1')).toHaveLength(1);
    expect(heading.parentElement!.classList).toContain('!max-w-none');
    expect(target.querySelector('section [data-testid="primary-action"]')).not.toBeNull();
    expect(routeTitles).toEqual(['Jane Doe']);
    await expectNoAxeViolations(target);
  });

  it('puts the test id and class on the outer element', async () => {
    const target = await render({ title: 'Jobs', 'data-testid': 'admin-jobs', class: 'bg-base-200' } as AdminPageProps);
    const outer = target.firstElementChild as HTMLElement;
    expect(outer.getAttribute('data-testid')).toBe('admin-jobs');
    expect(outer.classList).toContain('bg-base-200');
  });
});
