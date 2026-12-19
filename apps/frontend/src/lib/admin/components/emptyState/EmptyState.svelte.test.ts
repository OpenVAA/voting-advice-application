/**
 * `EmptyState.svelte`: the message, the optional icon and action, the forwarded test id and the absence of a live role.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { EmptyStateProps } from './EmptyState.type';

const EmptyState = (await import('./EmptyState.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

async function render(props: EmptyStateProps): Promise<HTMLElement> {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(EmptyState, { target, props });
  flushSync();
  await tick();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

describe('EmptyState', () => {
  it('renders the message in a centred column with no icon, no action and no role', async () => {
    const target = await render({ message: 'No contestants yet.' });
    const outer = target.firstElementChild as HTMLElement;
    expect(outer.tagName).toBe('DIV');
    for (const cls of ['flex', 'flex-col', 'items-center', 'gap-md', 'py-lg', 'text-center'])
      expect(outer.classList).toContain(cls);
    const paragraph = outer.querySelector('p')!;
    expect(paragraph.textContent).toBe('No contestants yet.');
    expect(outer.querySelector('svg')).toBeNull();
    expect(outer.hasAttribute('role')).toBe(false);
    expect(outer.hasAttribute('aria-live')).toBe(false);
    expect(target.querySelector('[role="status"], [role="alert"], [aria-live]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('renders an aria-hidden large icon above the message', async () => {
    const target = await render({ message: 'No results.', icon: 'info' });
    const svg = target.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.classList).toContain('text-secondary');
    expect(svg.classList).toContain('h-32');
    const paragraph = target.querySelector('p')!;
    expect(svg.compareDocumentPosition(paragraph) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(target);
  });

  it('renders the action after the message', async () => {
    const action = createRawSnippet(() => ({ render: () => '<a href="/admin/contestants">Clear filters</a>' }));
    const target = await render({ message: 'No results.', action });
    const paragraph = target.querySelector('p')!;
    const link = target.querySelector('a')!;
    expect(link.textContent).toBe('Clear filters');
    expect(paragraph.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(target);
  });

  it('puts the test id and class on the outer element', async () => {
    const target = await render({
      message: 'No results.',
      'data-testid': 'admin-list-empty',
      class: 'mt-md'
    } as EmptyStateProps);
    const outer = target.firstElementChild as HTMLElement;
    expect(outer.getAttribute('data-testid')).toBe('admin-list-empty');
    expect(outer.classList).toContain('mt-md');
    expect(outer.classList).toContain('py-lg');
    await expectNoAxeViolations(target);
  });
});
