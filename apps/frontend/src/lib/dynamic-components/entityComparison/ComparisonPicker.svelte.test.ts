/**
 * `ComparisonPicker`: how many it says are compared, and what its checkboxes, cards and title do. A message is its key, with its parameters.
 */

import { DataRoot } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';

const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));

const context = {
  t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join()}` : key),
  darkMode: false
};
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));

installResizeObserver();

const { default: ComparisonPicker } = await import('./ComparisonPicker.svelte');

const root = new DataRoot();
root.provideEntityData(
  ['ada', 'bo'].map((id) => ({ type: 'candidate', id, firstName: id, lastName: 'Beta' }) as const)
);
const entities = ['ada', 'bo'].map((id) => root.getEntity('candidate', id));

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(leftOut: Array<string> = [], onAdd?: () => void) {
  const target = document.body.appendChild(document.createElement('div'));
  const onToggle = vi.fn();
  const onOpen = vi.fn();
  const component = mount(ComparisonPicker, {
    target,
    props: { entities, leftOut: new Set(leftOut), closeHref: '/bookmarks', onToggle, onOpen, onAdd }
  });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return { target, title: target.querySelector('h2')!, onToggle, onOpen };
}

describe('ComparisonPicker', () => {
  it('counts those that are not left out, and asks for one when all are', () => {
    const some = render(['bo']);
    expect(some.title.textContent?.trim()).toBe('bookmarks.compare.comparing results.candidate.numShown 1');
    expect(some.target.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
    teardown?.();
    const { target, title } = render(['ada', 'bo']);
    expect(title.textContent?.trim()).toBe('bookmarks.compare.open');
    expect(target.querySelector('[role="status"]')?.textContent).toContain('bookmarks.compare.needOne');
  });

  it('reports a checkbox and a card, and closes from its title and its button', () => {
    const { target, title, onToggle, onOpen } = render(['bo']);
    const boxes = [...target.querySelectorAll<HTMLInputElement>('input')];
    expect(boxes.map(({ checked }) => checked)).toEqual([true, false]);
    boxes[1].click();
    expect(onToggle).toHaveBeenCalledExactlyOnceWith('bo');
    target.querySelector<HTMLElement>('[data-testid="bookmarks-compare-open-entity"]')!.click();
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(entities[0]);
    expect(target.querySelector('a')?.getAttribute('href')).toBe('/bookmarks');
    title.click();
    expect(goto).toHaveBeenCalledExactlyOnceWith('/bookmarks', { reset: false });
  });

  it('offers to add entities only when they can be added', () => {
    const add = '[data-testid="bookmarks-compare-add"]';
    expect(render().target.querySelector(add)).toBeNull();
    teardown?.();
    const onAdd = vi.fn();
    render([], onAdd).target.querySelector<HTMLElement>(add)!.click();
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it('has no WCAG 2.1 A or AA violation', async () => {
    await expectNoAxeViolations(render(['bo'], () => undefined).target);
  });
});
