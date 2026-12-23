/**
 * `Popover.svelte`: opening, the panel's name and focus, closing from its content and by Escape.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout } from '../popup/popup.testUtils';

vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));

const Popover = (await import('./Popover.svelte')).default;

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

const children = createRawSnippet<[() => void]>((close) => ({
  render: () => '<button id="done">Done</button>',
  setup: (node) => node.addEventListener('click', () => close()())
}));

function render(label?: string): HTMLButtonElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Popover, { target, props: { text: 'Columns', label, children } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target.querySelector('button')!;
}

function panel(): HTMLElement | null {
  return document.querySelector('[role="dialog"]');
}

describe('Popover', () => {
  it('opens a named panel, moves focus in, and gives it back on Escape', async () => {
    const button = render();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.focus();
    button.click();
    await settle();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel()?.getAttribute('aria-label')).toBe('Columns');
    expect(panel()!.contains(document.activeElement)).toBe(true);
    await expectNoAxeViolations(document.body);
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await settle();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('takes a name of its own and closes from its content', async () => {
    const button = render('Choose columns');
    button.click();
    await settle();
    expect(panel()?.getAttribute('aria-label')).toBe('Choose columns');
    document.querySelector<HTMLElement>('#done')!.click();
    await settle();
    expect(panel()).toBeNull();
  });
});
