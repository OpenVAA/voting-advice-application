/**
 * Adding and deleting the chosen options of a `select-multiple` `Input` from the keyboard, and what a screen reader is told.
 *
 * A browser that changes a closed dropdown's option on an arrow key fires `change` while the key is handled. Were that change an addition, every arrow press would add the option it reached, take it out of the dropdown and reset the dropdown, so that nothing is left to read. The option reached is only shown; Enter or the Add button adds it. A choice in the pointer's or the platform's menu fires `change` with no key before it, and is added at once.
 *
 * The mocked `t` answers a key followed by its parameters as JSON, so names and announcements can be read back.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from './liveAnnouncer.svelte';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const ID = 'subject';
const LABEL = 'Languages';
const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' }
];
const ADD = '[data-testid="input-option-add"]';
const DELETE = '[data-testid="input-option-delete"]';
const STATUS = '[data-testid="input-option-move-status"]';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<InputProps> & { onChange?: (value: unknown) => void }): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, {
    target,
    props: { type: 'select-multiple', id: ID, label: LABEL, options: OPTIONS, ...props } as InputProps
  });
  flushSync();
}

function dropdown(): HTMLSelectElement {
  return target.querySelector<HTMLSelectElement>(`#${ID}`)!;
}

/** The labels of the chosen rows, in order. */
function chosen(): Array<string | undefined> {
  return [...target.querySelectorAll('[data-testid="input-option-chosen"]')].map((span) => span.textContent?.trim());
}

/** The labels of the options the dropdown offers, its placeholder left out. */
function offered(): Array<string | undefined> {
  return [...dropdown().options].slice(1).map((option) => option.textContent?.trim());
}

/** Press `key` in the dropdown. With `changeTo`, the browser changes the dropdown's option while the key is handled, as a closed dropdown does on an arrow key in some browsers. */
function press(key: string, changeTo?: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  dropdown().dispatchEvent(event);
  if (changeTo !== undefined) choose(changeTo);
  flushSync();
  return event;
}

/** Change the dropdown's option and fire `change`, as a choice does. */
function choose(value: string): void {
  dropdown().value = value;
  dropdown().dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
  await Promise.resolve();
  flushSync();
}

/** The selection as the mocked `t` renders it, for an input that is not `ordered`. */
function selection(...labels: Array<string>): string {
  return `components.input.selectedOptions:${JSON.stringify({ options: labels.join(', ') })}`;
}

async function expectAnnounced(text: string): Promise<void> {
  await vi.waitFor(() => expect(target.querySelector(STATUS)?.textContent).toBe(text), {
    timeout: ANNOUNCEMENT_DELAY_MS + 1000
  });
}

describe('Input select-multiple — the dropdown', () => {
  it('opens on an enabled prompt with an empty value, which adds nothing', () => {
    const onChange = vi.fn();
    render({ value: [], onChange });

    const prompt = dropdown().options[0];
    expect(prompt.disabled).toBe(false);
    expect(prompt.value).toBe('');
    expect(dropdown().selectedIndex).toBe(0);

    choose('');

    expect(onChange).not.toHaveBeenCalled();
    expect(chosen()).toEqual([]);
  });

  it('is described by the selection, numbered when ordered', () => {
    render({ value: ['c', 'a'], ordered: true });

    const selectionId = dropdown().getAttribute('aria-describedby')?.split(' ')[0];
    expect(target.querySelector(`#${selectionId}`)?.textContent).toBe(
      `components.input.selectedOptions:${JSON.stringify({ options: '1. C, 2. A' })}`
    );
  });
});

describe('Input select-multiple — adding an option', () => {
  it('adds an option chosen with no key before it at once, and announces it', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });

    choose('b');

    expect(onChange).toHaveBeenLastCalledWith(['b']);
    expect(chosen()).toEqual(['B']);
    expect(dropdown().selectedIndex).toBe(0);
    expect(target.querySelector(ADD)).toBeNull();
    await expectAnnounced(`components.input.optionAdded:${JSON.stringify({ option: 'B', selection: selection('B') })}`);
  });

  it('only shows an option the arrow keys reach, so that each one stays in the dropdown to be read', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });
    dropdown().focus();

    press('ArrowDown', 'a');
    press('ArrowDown', 'b');
    await new Promise((resolve) => setTimeout(resolve));

    expect(onChange).not.toHaveBeenCalled();
    expect(chosen()).toEqual([]);
    expect(offered()).toEqual(['A', 'B', 'C']);
    expect(dropdown().value).toBe('b');
    expect(target.querySelector(ADD)?.getAttribute('aria-label')).toBe(
      `components.input.addOption:${JSON.stringify({ option: 'B' })}, ${LABEL}`
    );
  });

  it('only shows an option reached by typing its first letter', () => {
    const onChange = vi.fn();
    render({ value: [], onChange });

    press('c', 'c');

    expect(onChange).not.toHaveBeenCalled();
    expect(dropdown().value).toBe('c');
  });

  it('adds the option shown on Enter, keeping focus on the dropdown, and announces it', async () => {
    const onChange = vi.fn();
    render({ value: ['a'], onChange });
    dropdown().focus();
    press('ArrowDown', 'c');
    await new Promise((resolve) => setTimeout(resolve));

    const enter = press('Enter');

    expect(enter.defaultPrevented).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c']);
    expect(chosen()).toEqual(['A', 'C']);
    expect(dropdown().selectedIndex).toBe(0);
    expect(target.querySelector(ADD)).toBeNull();
    expect(document.activeElement).toBe(dropdown());
    await expectAnnounced(
      `components.input.optionAdded:${JSON.stringify({ option: 'C', selection: selection('A', 'C') })}`
    );
  });

  it('adds the option shown from the Add button and returns focus to the dropdown', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });
    press('ArrowDown', 'a');
    await new Promise((resolve) => setTimeout(resolve));
    const add = target.querySelector<HTMLButtonElement>(ADD)!;
    add.focus();

    add.click();
    flushSync();

    expect(onChange).toHaveBeenLastCalledWith(['a']);
    expect(document.activeElement).toBe(dropdown());
    expect(target.querySelector(ADD)).toBeNull();
  });

  it('adds nothing on Enter while the dropdown shows its placeholder', () => {
    const onChange = vi.fn();
    render({ value: [], onChange });

    const enter = press('Enter');

    expect(enter.defaultPrevented).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('adds an option chosen in a menu that a key opened while the key was still being handled', () => {
    const onChange = vi.fn();
    render({ value: [], onChange });
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);

    press('ArrowDown');
    now.mockReturnValue(3000);
    choose('b');
    now.mockRestore();

    expect(onChange).toHaveBeenLastCalledWith(['b']);
  });

  it('adds an option chosen in the menu after a key that opened it, once that key has been handled', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });

    press('ArrowDown');
    await new Promise((resolve) => setTimeout(resolve));
    choose('b');

    expect(onChange).toHaveBeenLastCalledWith(['b']);
  });
});

describe('Input select-multiple — deleting an option', () => {
  /** The delete button of the chosen row at `index`. */
  function deleteButton(index: number): HTMLButtonElement {
    return target.querySelectorAll<HTMLButtonElement>(DELETE)[index];
  }

  it('names each delete button after its option, its position and the label', () => {
    render({ value: ['a', 'b'] });

    expect(deleteButton(1).textContent?.trim()).toBe(
      `components.input.deleteOption:${JSON.stringify({ option: 'B' })}, components.input.itemPosition:${JSON.stringify({ position: '2', count: '2' })}, ${LABEL}`
    );
  });

  it('moves focus to the previous option’s delete button and announces the removal', async () => {
    const onChange = vi.fn();
    render({ value: ['a', 'b', 'c'], onChange });
    deleteButton(2).focus();

    deleteButton(2).click();
    await settle();

    expect(onChange).toHaveBeenLastCalledWith(['a', 'b']);
    expect(chosen()).toEqual(['A', 'B']);
    expect(document.activeElement).toBe(deleteButton(1));
    await expectAnnounced(
      `components.input.optionRemoved:${JSON.stringify({ option: 'C', selection: selection('A', 'B') })}`
    );
  });

  it('moves focus to the next option’s delete button when the first is deleted', async () => {
    render({ value: ['a', 'b', 'c'] });
    deleteButton(0).focus();

    deleteButton(0).click();
    await settle();

    expect(chosen()).toEqual(['B', 'C']);
    expect(document.activeElement).toBe(deleteButton(0));
    expect(deleteButton(0).dataset.optionId).toBe('b');
  });

  it('moves focus to the dropdown when the only chosen option is deleted', async () => {
    render({ value: ['b'] });
    deleteButton(0).focus();

    deleteButton(0).click();
    await settle();

    expect(chosen()).toEqual([]);
    expect(document.activeElement).toBe(dropdown());
    await expectAnnounced(
      `components.input.optionRemoved:${JSON.stringify({ option: 'B', selection: 'components.input.noneSelected' })}`
    );
  });
});
