/**
 * `Select` with `autocomplete="on"`, mounted for real: the combobox under the keyboard.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { Select } = await import('.');

const OPTIONS = [
  { id: 'north', label: 'Region North' },
  { id: 'south', label: 'Region South' },
  { id: 'west', label: 'Region West' }
];

let teardown: Array<() => void> = [];

beforeAll(() => {
  // jsdom does not lay out, and has no `scrollIntoView`, which moving the highlight calls.
  Element.prototype.scrollIntoView ??= () => undefined;
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(extra: Record<string, unknown> = {}): {
  input: HTMLInputElement;
  selected: () => string;
  changes: Array<string>;
  component: { focus: () => void };
} {
  const bound = $state({ selected: '' });
  const changes: Array<string> = [];
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Select as Component<never>, {
    target,
    props: {
      options: OPTIONS,
      label: 'Region',
      autocomplete: 'on',
      ...extra,
      onChange: (value: string) => changes.push(value),
      get selected() {
        return bound.selected;
      },
      set selected(value: string) {
        bound.selected = value;
      }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return {
    input: target.querySelector<HTMLInputElement>('[role="combobox"]')!,
    selected: () => bound.selected,
    changes,
    component: component as unknown as { focus: () => void }
  };
}

/**
 * Dispatch a keydown on the combobox and let the component settle.
 * @returns The dispatched event.
 */
async function press(input: HTMLInputElement, key: string): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  input.dispatchEvent(event);
  flushSync();
  await tick();
  return event;
}

/** Focus the combobox, which opens its list. */
async function open(input: HTMLInputElement): Promise<void> {
  input.focus();
  flushSync();
  await tick();
  flushSync();
}

describe('Select combobox keyboard', () => {
  it('keeps the options out of the tab order', async () => {
    const { input } = render();
    await open(input);

    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options).toHaveLength(3);
    for (const option of options) expect(option.tabIndex).toBe(-1);
  });

  it('chooses the highlighted option with Enter and keeps focus on the input', async () => {
    const { input, selected, changes } = render();
    await open(input);

    await press(input, 'ArrowDown');
    await press(input, 'ArrowDown');
    await press(input, 'Enter');

    expect(selected()).toBe('south');
    expect(changes).toEqual(['south']);
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('reopens the list with an arrow key after a choice', async () => {
    const { input } = render();
    await open(input);
    await press(input, 'ArrowDown');
    await press(input, 'Enter');

    await press(input, 'ArrowDown');

    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(3);
  });

  it('closes the list with Escape, keeping focus and the choice', async () => {
    const { input, selected } = render();
    await open(input);
    await press(input, 'ArrowDown');
    await press(input, 'Enter');
    await press(input, 'ArrowDown');
    await press(input, 'ArrowDown');

    const event = await press(input, 'Escape');

    expect(event.defaultPrevented).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(input);
    expect(selected()).toBe('north');
  });

  it('reopens the list on a click while the input keeps focus', async () => {
    const { input } = render();
    await open(input);
    await press(input, 'Escape');

    input.click();
    flushSync();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(3);
  });

  it('leaves Escape alone while the list is closed', async () => {
    const { input } = render();
    await open(input);
    await press(input, 'Escape');

    expect((await press(input, 'Escape')).defaultPrevented).toBe(false);
  });

  it('chooses the highlighted option on Tab without taking focus from the browser', async () => {
    const { input, selected } = render();
    await open(input);
    await press(input, 'ArrowDown');

    const event = await press(input, 'Tab');

    expect(event.defaultPrevented).toBe(false);
    expect(selected()).toBe('north');
    expect(document.activeElement).toBe(input);
  });
});

describe('Select combobox options', () => {
  it('shows the chosen option by its bare label and marks it in the list with a hidden icon', async () => {
    const { input } = render();
    await open(input);
    await press(input, 'ArrowDown');
    await press(input, 'Enter');

    expect(input.value).toBe('Region North');

    await press(input, 'ArrowDown');
    const chosen = document.querySelector('[role="option"][aria-selected="true"]')!;
    expect(chosen.textContent?.trim()).toBe('Region North');
    expect(chosen.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows a single option as text named by its label', () => {
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(Select as Component<never>, {
      target,
      props: { options: [OPTIONS[0]], label: 'Region' } as never
    });
    flushSync();
    teardown.push(() => {
      unmount(component);
      target.remove();
    });

    const text = target.querySelector('p')!;
    expect(text.hasAttribute('aria-label')).toBe(false);
    expect(text.querySelector('.sr-only')?.textContent).toBe('Region');
    expect(text.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(text.textContent?.replace(/\s+/g, ' ').trim()).toBe('Region Region North');
  });

  it('offers a single option without choosing it when autoSelectSingle is false', () => {
    const { input, selected, changes } = render({ options: [OPTIONS[0]], autoSelectSingle: false });

    expect(input).not.toBeNull();
    expect(selected()).toBe('');
    expect(changes).toEqual([]);
  });

  it('is named by aria-labelledby instead of its label', () => {
    const { input } = render({ 'aria-labelledby': 'outside' });

    expect(input.hasAttribute('aria-label')).toBe(false);
    expect(input.getAttribute('aria-labelledby')).toBe('outside');
  });

  it('is named by its label and prompts with it when no placeholder is given', () => {
    const { input } = render();

    expect(input.getAttribute('aria-label')).toBe('Region');
    expect(input.placeholder).toBe('Region');
  });

  it('prompts with its placeholder, apart from its label', () => {
    const { input } = render({ placeholder: 'Pick a region' });

    expect(input.getAttribute('aria-label')).toBe('Region');
    expect(input.placeholder).toBe('Pick a region');
  });

  it('passes a description and an error state to the input', () => {
    const { input } = render({ id: 'region', 'aria-describedby': 'help', 'aria-invalid': 'true' });

    expect(input.id).toBe('region');
    expect(input.getAttribute('aria-describedby')).toBe('help');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('opens its list when focused through focus()', async () => {
    const { input, component } = render();

    component.focus();
    flushSync();
    await tick();
    flushSync();

    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-expanded')).toBe('true');
  });

  it('is disabled with disabled', () => {
    expect(render({ disabled: true }).input.disabled).toBe(true);
  });
});
