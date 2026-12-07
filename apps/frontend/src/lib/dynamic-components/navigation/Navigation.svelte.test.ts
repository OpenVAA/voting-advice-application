/**
 * `Navigation`, mounted for real: the arrow keys, Home and End move focus between the menu's items.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Navigation from './Navigation.svelte';

const items = createRawSnippet(() => ({
  render: () =>
    '<div><button id="close" type="button">Close</button><a id="first" href="/first">First</a><button id="off" type="button" disabled>Off</button><a id="last" href="/last">Last</a></div>'
}));

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Navigation, { target, props: { children: items } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/**
 * Dispatch a keydown on the focused element.
 * @returns The dispatched event.
 */
function press(key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  document.activeElement!.dispatchEvent(event);
  return event;
}

describe('Navigation keyboard', () => {
  it('moves between the links and enabled buttons with the arrow keys, wrapping at either end', () => {
    const target = render();
    // jsdom lays nothing out, so every item is given a box for the visibility check.
    for (const item of target.querySelectorAll<HTMLElement>('a, button'))
      item.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList;
    target.querySelector<HTMLElement>('#close')!.focus();

    expect(press('ArrowDown').defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('first');
    press('ArrowDown');
    expect(document.activeElement?.id).toBe('last');
    press('ArrowDown');
    expect(document.activeElement?.id).toBe('close');
    press('ArrowUp');
    expect(document.activeElement?.id).toBe('last');
    press('Home');
    expect(document.activeElement?.id).toBe('close');
    press('End');
    expect(document.activeElement?.id).toBe('last');
  });

  it('leaves other keys alone', () => {
    const target = render();
    target.querySelector<HTMLElement>('#close')!.focus();
    expect(press('a').defaultPrevented).toBe(false);
    expect(document.activeElement?.id).toBe('close');
  });
});

describe('Navigation tab stop', () => {
  it('makes the first item the only tab stop', () => {
    const target = render();
    const tabIndexes = [...target.querySelectorAll<HTMLElement>('a, button:not([disabled])')].map((item) => [
      item.id,
      item.tabIndex
    ]);
    expect(tabIndexes).toEqual([
      ['close', 0],
      ['first', -1],
      ['last', -1]
    ]);
  });

  it('moves the tab stop to the item that gets focus', () => {
    const target = render();
    for (const item of target.querySelectorAll<HTMLElement>('a, button'))
      item.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList;
    target.querySelector<HTMLElement>('#close')!.focus();
    press('ArrowDown');

    expect(target.querySelector<HTMLElement>('#first')!.tabIndex).toBe(0);
    expect(target.querySelector<HTMLElement>('#close')!.tabIndex).toBe(-1);
    expect(target.querySelector<HTMLElement>('#last')!.tabIndex).toBe(-1);
  });
});
