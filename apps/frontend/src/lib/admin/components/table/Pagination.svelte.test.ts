/**
 * `Pagination.svelte`: the labelled pager below an admin list, with Previous and Next as links, the pages by number between them, the caller's test ids and nothing at all on a single first page.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { PaginationProps } from './Pagination.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const navigation = vi.hoisted(() => ({ before: () => {}, after: () => {} }));
vi.mock('$app/navigation', () => ({
  onNavigate: (callback: () => void) => (navigation.before = callback),
  afterNavigate: (callback: () => void) => (navigation.after = callback)
}));

const Pagination = (await import('./Pagination.svelte')).default;

const TEST_IDS = { navTestId: 'test-pager', previousTestId: 'test-previous', nextTestId: 'test-next' };

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

async function render(props: PaginationProps): Promise<HTMLElement> {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Pagination, { target, props });
  flushSync();
  await tick();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function href(page: number): string {
  return `/list?page=${page}`;
}

function byTestId(target: HTMLElement, id: string): HTMLElement | null {
  return target.querySelector(`[data-testid="${id}"]`);
}

describe('Pagination', () => {
  it('renders a labelled nav with the page count and Next only on the first page', async () => {
    const target = await render({ page: 1, pageCount: 3, href, ...TEST_IDS });
    const nav = byTestId(target, 'test-pager')!;
    expect(nav.tagName).toBe('NAV');
    expect(nav.getAttribute('aria-label')).toBe('adminApp.components.pagination.label');
    for (const cls of ['sticky', 'bottom-0', 'flex', 'justify-center']) expect(nav.classList).toContain(cls);
    expect(byTestId(target, 'test-previous')).toBeNull();
    expect(nav.querySelector('span')?.textContent).toBe('adminApp.components.pagination.pageOf{"page":1,"pages":3}');
    const next = byTestId(target, 'test-next')!;
    expect(next.tagName).toBe('A');
    expect(next.getAttribute('href')).toBe('/list?page=2');
    expect(next.getAttribute('aria-label')).toBe('adminApp.components.pagination.next');
    expect(next.dataset.sveltekitReset).toBe('false');
    await expectNoAxeViolations(target);
  });

  it('links both ways on a middle page', async () => {
    const target = await render({ page: 2, pageCount: 3, href, ...TEST_IDS });
    expect(byTestId(target, 'test-previous')?.getAttribute('href')).toBe('/list?page=1');
    expect(byTestId(target, 'test-previous')?.getAttribute('aria-label')).toBe(
      'adminApp.components.pagination.previous'
    );
    expect(byTestId(target, 'test-next')?.getAttribute('href')).toBe('/list?page=3');
    await expectNoAxeViolations(target);
  });

  it('has only Previous on the last page', async () => {
    const target = await render({ page: 3, pageCount: 3, href, ...TEST_IDS });
    expect(byTestId(target, 'test-previous')?.getAttribute('href')).toBe('/list?page=2');
    expect(byTestId(target, 'test-next')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('renders nothing on a single first page', async () => {
    const target = await render({ page: 1, pageCount: 1, href, ...TEST_IDS });
    expect(target.querySelector('nav')).toBeNull();
    expect(target.textContent?.trim()).toBe('');
  });

  it('keeps the way back on a page past the last', async () => {
    const target = await render({ page: 4, pageCount: 1, href, ...TEST_IDS });
    expect(byTestId(target, 'test-pager')).not.toBeNull();
    expect(byTestId(target, 'test-previous')?.getAttribute('href')).toBe('/list?page=3');
    expect(byTestId(target, 'test-next')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('links the pages by number, the current one marked and no link, and leaves out the far ones of many', async () => {
    const few = await render({ page: 2, pageCount: 3, href, ...TEST_IDS });
    expect(byTestId(few, 'test-pager-page-1')?.getAttribute('href')).toBe('/list?page=1');
    expect(byTestId(few, 'test-pager-page-2')).toBeNull();
    expect(few.querySelector('[aria-current="page"]')?.textContent).toBe('2');
    const many = await render({ page: 10, pageCount: 40, href, ...TEST_IDS });
    const linked = [...many.querySelectorAll('a[data-testid^="test-pager-page-"]')].map((each) => each.textContent);
    expect(linked).toEqual(['1', '9', '11', '40']);
    await expectNoAxeViolations(many);
  });

  it('keeps the focus on navigation', async () => {
    const target = await render({ page: 1, pageCount: 3, href, ...TEST_IDS });
    expect(byTestId(target, 'test-pager')!.hasAttribute('data-keep-focus-on-nav')).toBe(true);
  });

  it('gives the focus of a followed page number to the current page, and takes none from elsewhere', async () => {
    const props = $state({ page: 1, pageCount: 3, href, ...TEST_IDS });
    const target = await render(props);
    function goTo(page: number): void {
      navigation.before();
      props.page = page;
      flushSync();
      navigation.after();
    }
    byTestId(target, 'test-pager-page-2')!.focus();
    goTo(2);
    expect(document.activeElement?.getAttribute('aria-current')).toBe('page');
    expect(document.activeElement?.textContent).toBe('2');
    (document.activeElement as HTMLElement).blur();
    goTo(3);
    expect(document.activeElement).toBe(document.body);
  });
});
