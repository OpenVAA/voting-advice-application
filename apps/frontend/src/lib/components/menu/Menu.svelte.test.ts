/**
 * `Menu`: what opens and closes it, where the focus goes, and what its items are to assistive technology.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { Menu } from '.';
import type { MenuItem, MenuTriggerAttributes } from '.';

const ITEMS: Array<MenuItem> = [
  { id: 'copy', text: 'Copy', icon: 'copy' },
  { id: 'email', text: 'Email', href: 'mailto:' },
  { id: 'share', text: 'Share' }
];

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(props: { selected?: string } = {}): {
  target: HTMLElement;
  button: HTMLElement;
  onSelect: ReturnType<typeof vi.fn>;
} {
  const target = document.body.appendChild(document.createElement('div'));
  const onSelect = vi.fn();
  const trigger = createRawSnippet((attributes: () => MenuTriggerAttributes) => ({
    render: () => '<button>Open</button>',
    setup: (element) => {
      $effect(() => {
        const { onclick, ...rest } = attributes();
        (element as HTMLElement).onclick = onclick;
        for (const [name, value] of Object.entries(rest)) element.setAttribute(name, `${value}`);
      });
    }
  }));
  const component = mount(Menu, {
    target,
    props: { label: 'Take the list', items: ITEMS, trigger, onSelect, ...props }
  });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return { target, button: target.querySelector('button')!, onSelect };
}

function items(target: HTMLElement): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>('[role^=menuitem]')];
}

function press(key: string): void {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

async function open(button: HTMLElement): Promise<void> {
  button.click();
  await tick();
}

describe('Menu', () => {
  it('opens with the focus on the first item, moves it with the arrows and gives it back on Escape', async () => {
    const { target, button } = render();
    expect(items(target)).toHaveLength(0);
    await open(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(items(target)[0]);
    press('ArrowUp');
    expect(document.activeElement).toBe(items(target)[2]);
    press('Escape');
    flushSync();
    expect(items(target)).toHaveLength(0);
    expect(document.activeElement).toBe(button);
  });

  it('closes on a press of an item, which it reports, and has links as links', async () => {
    const { target, button, onSelect } = render();
    await open(button);
    expect(items(target).map(({ tagName }) => tagName)).toEqual(['BUTTON', 'A', 'BUTTON']);
    items(target)[0].click();
    flushSync();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(ITEMS[0]);
    expect(items(target)).toHaveLength(0);
    expect(document.activeElement).toBe(button);
  });

  it('closes on a press outside', async () => {
    const { target, button } = render();
    await open(button);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    flushSync();
    expect(items(target)).toHaveLength(0);
  });

  it('is a choice of one with `selected`, and opens on it', async () => {
    const { target, button } = render({ selected: 'share' });
    await open(button);
    expect(items(target).map((item) => [item.role, item.getAttribute('aria-checked')])).toEqual([
      ['menuitemradio', 'false'],
      ['menuitemradio', 'false'],
      ['menuitemradio', 'true']
    ]);
    expect(document.activeElement).toBe(items(target)[2]);
    await expectNoAxeViolations(target);
  });
});
