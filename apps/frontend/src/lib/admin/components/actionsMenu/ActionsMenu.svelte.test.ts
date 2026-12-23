/**
 * `ActionsMenu.svelte`: opening by keyboard, choosing, links, items with a reason, and Escape.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout } from '../popup/popup.testUtils';
import type { ActionsMenuProps } from './ActionsMenu.type';

vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));

const ActionsMenu = (await import('./ActionsMenu.svelte')).default;

let teardown: Array<() => void> = [];

beforeAll(mockLayout);

afterEach(async () => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  await settle();
});

async function settle(): Promise<void> {
  flushSync();
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 20));
  flushSync();
}

function render(items: ActionsMenuProps['items'], props: Partial<ActionsMenuProps> = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(ActionsMenu, { target, props: { label: 'Actions of A', items, ...props } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function trigger(): HTMLElement {
  return document.querySelector<HTMLElement>('[aria-haspopup="menu"]')!;
}
function items(): Array<HTMLElement> {
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
}

async function press(key: string): Promise<void> {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  await settle();
}

async function openByKeyboard(): Promise<void> {
  trigger().focus();
  await press('ArrowDown');
}

describe('ActionsMenu', () => {
  it('names its button and menu, and moves focus in and back out', async () => {
    const target = render([{ id: 'a', label: 'Edit' }], { 'data-testid': 'menu' });
    expect(trigger().getAttribute('aria-label')).toBe('Actions of A');
    expect(trigger().getAttribute('data-testid')).toBe('menu');
    await expectNoAxeViolations(target);
    await openByKeyboard();
    expect(document.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Actions of A');
    expect(document.activeElement).toBe(items()[0]);
    await expectNoAxeViolations(document.body);
    await press('Escape');
    expect(items()).toEqual([]);
    expect(document.activeElement).toBe(trigger());
  });

  it('calls the chosen action once and closes', async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render([
      { id: 'edit', label: 'Edit', onSelect: onEdit },
      { id: 'delete', label: 'Delete', destructive: true, onSelect: onDelete, testId: 'delete' }
    ]);
    await openByKeyboard();
    await press('ArrowDown');
    expect(document.activeElement?.getAttribute('data-testid')).toBe('delete');
    expect(items()[1].className).toContain('text-error');
    await press('Enter');
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
    expect(items()).toEqual([]);
  });

  it('renders an item with an href as a link', async () => {
    render([{ id: 'open', label: 'Open', href: '#open' }]);
    await openByKeyboard();
    expect(items()[0].tagName).toBe('A');
    expect(items()[0].getAttribute('href')).toBe('#open');
  });

  it('keeps an item with a reason reachable, says why and does nothing', async () => {
    const onSelect = vi.fn();
    render([{ id: 'delete', label: 'Delete', disabledReason: 'In use', href: '#x', onSelect }]);
    await openByKeyboard();
    expect(document.activeElement).toBe(items()[0]);
    expect(items()[0].getAttribute('aria-disabled')).toBe('true');
    expect(items()[0].textContent).toContain('In use');
    expect(items()[0].tagName).toBe('DIV');
    await press('Enter');
    expect(onSelect).not.toHaveBeenCalled();
    expect(items()).toHaveLength(1);
  });

  it('renders nothing without items', () => {
    expect(render([]).querySelector('button')).toBeNull();
  });
});
