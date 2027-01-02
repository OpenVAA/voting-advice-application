/**
 * The project chooser of the Admin App's menu, mounted against a fake admin context: the open project's name, a link per project that reloads the document, the status of a project that is not active, and the search field from eight projects on.
 *
 * Messages render as their keys, a message with a payload as its key followed by the payload.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProjectChoice } from '#lib/extension/types.ts';

function t(key: string, payload?: Record<string, unknown>): string {
  return payload ? `${key} ${JSON.stringify(payload)}` : key;
}

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => ({ t }) }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const { default: ProjectChooser } = await import('./ProjectChooser.svelte');

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

function choices(count: number): Array<ProjectChoice> {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `Project ${String.fromCharCode(65 + i)}`,
    status: i === 1 ? 'archived' : 'active',
    current: i === 0
  }));
}

function show(projects: Array<ProjectChoice>): void {
  component = mount(ProjectChooser, {
    target: document.body,
    props: { projects, currentProjectId: 'p0', hrefFor: (id: string) => `/admin/${id}` }
  });
  flushSync();
}

function links(): Array<HTMLAnchorElement> {
  return [...document.querySelectorAll<HTMLAnchorElement>('a[data-testid="admin-project-link"]')];
}

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('ProjectChooser', () => {
  it('names the open project and links to each project with a reload, the open one marked', () => {
    show(choices(3));
    expect(text(document.querySelector('[data-testid="admin-project-open"]'))).toBe('Project A');
    expect(links().map((a) => a.getAttribute('href'))).toEqual(['/admin/p0', '/admin/p1', '/admin/p2']);
    expect(links().every((a) => a.hasAttribute('data-sveltekit-reload'))).toBe(true);
    expect(links().map((a) => a.getAttribute('aria-current'))).toEqual(['true', null, null]);
  });

  it('tells the status of a project that is not active', () => {
    show(choices(3));
    expect(links().map(text)).toEqual(['Project A', 'Project B (adminApp.common.access.archived)', 'Project C']);
  });

  it('has no search field with fewer than eight projects', () => {
    show(choices(7));
    expect(document.querySelector('[data-testid="admin-project-search"]')).toBeNull();
  });

  it('narrows the list by name as it is typed, and tells how many were found', async () => {
    show(choices(8));
    const field = document.querySelector<HTMLInputElement>('[data-testid="admin-project-search"]');
    expect(field).not.toBeNull();
    field!.value = 'project c';
    field!.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(links().map(text)).toEqual(['Project C']));
    expect(text(document.querySelector('[data-testid="admin-project-found"]'))).toBe(
      'adminApp.common.projects.found {"count":1}'
    );

    field!.value = 'zzz';
    field!.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(links()).toHaveLength(0));
    expect(document.body.textContent).toContain('adminApp.common.projects.none');
  });

  it('finds a name whatever its diacritics', async () => {
    show([...choices(8), { id: 'p8', name: 'Åland', status: 'active', current: false }]);
    const field = document.querySelector<HTMLInputElement>('[data-testid="admin-project-search"]');
    field!.value = 'aland';
    field!.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(links().map(text)).toEqual(['Åland']));
  });
});
