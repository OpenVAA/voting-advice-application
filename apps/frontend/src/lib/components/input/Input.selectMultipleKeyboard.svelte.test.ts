/**
 * Adding and removing the selected options of a `select-multiple` `Input` from the keyboard, and what a screen reader is told.
 *
 * The options not yet selected are offered by the combobox of `Select`: the arrow keys move its highlighted option, which is the combobox's `aria-activedescendant`, and nothing is added until Enter or a click selects one. The combobox is then emptied for the next selection.
 *
 * The mocked `t` answers a key followed by its parameters as JSON, so names and announcements can be read back.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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
const REMOVE = '[data-testid="input-option-remove"]';
const STATUS = '[data-testid="input-option-status"]';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

beforeAll(() => {
  // jsdom does not lay out, and has no `scrollIntoView`, which moving the highlight calls.
  Element.prototype.scrollIntoView ??= () => undefined;
});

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

function combobox(): HTMLInputElement {
  return target.querySelector<HTMLInputElement>(`#${ID}`)!;
}

/** The labels of the selected rows, in order. */
function selected(): Array<string | undefined> {
  return [...target.querySelectorAll('[data-testid="input-option-selected"]')].map((span) => span.textContent?.trim());
}

/** The labels of the options the open list offers. */
function offered(): Array<string | undefined> {
  return [...target.querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim());
}

/** The label of the option the combobox highlights, if any. */
function highlighted(): string | undefined {
  const id = combobox().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent?.trim() : undefined;
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
  await Promise.resolve();
  flushSync();
}

/** Focus the combobox, which opens its list. */
async function open(): Promise<void> {
  combobox().focus();
  await settle();
}

/** Press `key` in the combobox and let the component settle. */
async function press(key: string): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  combobox().dispatchEvent(event);
  await settle();
  return event;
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

describe('Input select-multiple — the combobox', () => {
  it('is a combobox named by the label, prompting for the first selection with its list closed', () => {
    render({ value: [] });

    expect(combobox().getAttribute('role')).toBe('combobox');
    expect(combobox().getAttribute('aria-expanded')).toBe('false');
    expect(combobox().hasAttribute('aria-label')).toBe(false);
    expect(document.getElementById(combobox().getAttribute('aria-labelledby')!)?.textContent).toBe(LABEL);
    expect(combobox().placeholder).toBe('components.input.selectFirst');
  });

  it('is described by the selection, numbered when ordered', () => {
    render({ value: ['c', 'a'], ordered: true });

    const selectionId = combobox().getAttribute('aria-describedby')?.split(' ')[0];
    expect(target.querySelector(`#${selectionId}`)?.textContent).toBe(
      `components.input.selectedOptions:${JSON.stringify({ options: '1. C, 2. A' })}`
    );
  });

  it('offers only the options not yet selected', async () => {
    render({ value: ['b'] });

    await open();

    expect(combobox().getAttribute('aria-expanded')).toBe('true');
    expect(offered()).toEqual(['A', 'C']);
    expect(combobox().placeholder).toBe('components.input.selectAnother');
  });
});

describe('Input select-multiple — adding an option', () => {
  it('only highlights the options the arrow keys reach, so that each one is read', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });
    await open();

    await press('ArrowDown');
    expect(highlighted()).toBe('A');
    await press('ArrowDown');

    expect(highlighted()).toBe('B');
    expect(onChange).not.toHaveBeenCalled();
    expect(selected()).toEqual([]);
    expect(offered()).toEqual(['A', 'B', 'C']);
  });

  it('adds the highlighted option on Enter, keeping focus on the emptied combobox, and announces it', async () => {
    const onChange = vi.fn();
    render({ value: ['a'], onChange });
    await open();
    await press('ArrowDown');
    await press('ArrowDown');

    const enter = await press('Enter');

    expect(enter.defaultPrevented).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c']);
    expect(selected()).toEqual(['A', 'C']);
    expect(combobox().value).toBe('');
    expect(combobox().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(combobox());
    await expectAnnounced(
      `components.input.optionAdded:${JSON.stringify({ option: 'C', selection: selection('A', 'C') })}`
    );
  });

  it('adds an option clicked in the list', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });
    await open();

    target.querySelectorAll<HTMLElement>('[role="option"]')[1].click();
    await settle();

    expect(onChange).toHaveBeenLastCalledWith(['b']);
    expect(selected()).toEqual(['B']);
    expect(combobox().value).toBe('');
    await expectAnnounced(`components.input.optionAdded:${JSON.stringify({ option: 'B', selection: selection('B') })}`);
  });

  it('adds no option over its most, saying so without an error each time one is chosen', async () => {
    const onChange = vi.fn();
    let error: string | undefined = $state();
    render({
      value: ['a'],
      maxItems: 1,
      onChange,
      get error() {
        return error;
      },
      set error(next) {
        error = next;
      }
    });
    const limit = `components.input.selectionLimitReached:${JSON.stringify({ max: '1' })}`;
    const note = target.querySelector(`#${ID}-limit`);
    expect(note?.textContent).toBe(limit);
    expect(note?.closest('[aria-live]')).toBeNull();
    expect(combobox().getAttribute('aria-describedby')?.split(' ')).toContain(`${ID}-limit`);
    expect(combobox().placeholder).toBe('');

    for (const index of [0, 1]) {
      await open();
      target.querySelectorAll<HTMLElement>('[role="option"]')[index].click();
      await settle();

      expect(target.querySelector(STATUS)?.textContent).toBe('');
      await expectAnnounced(limit);
    }

    expect(onChange).not.toHaveBeenCalled();
    expect(selected()).toEqual(['A']);
    expect(combobox().hasAttribute('aria-invalid')).toBe(false);
    expect(error).toBeUndefined();
  });

  it('shows no limit note below its most, with every option selected or while locked', () => {
    for (const props of [
      { value: ['a'], maxItems: 2 },
      { value: ['a', 'b', 'c'], maxItems: 3 },
      { value: ['a'], maxItems: 1, locked: true }
    ]) {
      render(props);
      expect(target.querySelector(`#${ID}-limit`)).toBeNull();
      unmount(component!);
      component = undefined;
      target.remove();
    }
  });

  it('adds nothing on Enter while no option is highlighted', async () => {
    const onChange = vi.fn();
    render({ value: [], onChange });
    await open();

    await press('Enter');

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Input select-multiple — removing an option', () => {
  /** The Remove button of the selected row at `index`. */
  function removeButton(index: number): HTMLButtonElement {
    return target.querySelectorAll<HTMLButtonElement>(REMOVE)[index];
  }

  it('names each Remove button after its option, its position and the label', () => {
    render({ value: ['a', 'b'] });

    expect(removeButton(1).getAttribute('aria-label')).toBe(
      `components.input.removeOptionInField:${JSON.stringify({
        option: 'B',
        position: `components.input.itemPosition:${JSON.stringify({ position: '2', count: '2' })}`,
        field: LABEL
      })}`
    );
  });

  it('clears the error shown when an option is removed', async () => {
    const error = 'Too many';
    render({ value: ['a', 'b'], error } as Partial<InputProps>);
    expect(target.querySelector('[data-testid="input-error"]')).not.toBeNull();

    removeButton(1).click();
    await settle();

    expect(target.querySelector('[data-testid="input-error"]')).toBeNull();
  });

  it('moves focus to the previous option’s Remove button and announces the removal', async () => {
    const onChange = vi.fn();
    render({ value: ['a', 'b', 'c'], onChange });
    removeButton(2).focus();

    removeButton(2).click();
    await settle();

    expect(onChange).toHaveBeenLastCalledWith(['a', 'b']);
    expect(selected()).toEqual(['A', 'B']);
    expect(document.activeElement).toBe(removeButton(1));
    await expectAnnounced(
      `components.input.optionRemoved:${JSON.stringify({ option: 'C', selection: selection('A', 'B') })}`
    );
  });

  it('moves focus to the next option’s Remove button when the first is removed', async () => {
    render({ value: ['a', 'b', 'c'] });
    removeButton(0).focus();

    removeButton(0).click();
    await settle();

    expect(selected()).toEqual(['B', 'C']);
    expect(document.activeElement).toBe(removeButton(0));
    expect(removeButton(0).dataset.optionId).toBe('b');
  });

  it('moves focus to the combobox when the only selected option is removed', async () => {
    render({ value: ['b'] });
    removeButton(0).focus();

    removeButton(0).click();
    await settle();

    expect(selected()).toEqual([]);
    expect(document.activeElement).toBe(combobox());
    await expectAnnounced(
      `components.input.optionRemoved:${JSON.stringify({ option: 'B', selection: 'components.input.noneSelected' })}`
    );
  });
});
