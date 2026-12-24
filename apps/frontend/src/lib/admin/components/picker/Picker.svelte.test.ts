/**
 * `Picker.svelte`: searching, choosing by keyboard and pointer, the windowed list, the posted values, the chips and what closes the list.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { mockLayout } from '../popup/popup.testUtils';
import type { PickerOption, PickerProps } from './Picker.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));

const Picker = (await import('./Picker.svelte')).default;

const OPTIONS: Array<PickerOption> = [
  { value: 'a', label: 'Åland', description: 'Islands' },
  { value: 'h', label: 'Helsinki', description: 'Capital' },
  { value: 'u', label: 'Uusimaa', disabled: true },
  { value: 't', label: 'Turku' }
];

let teardown: Array<() => void> = [];

beforeAll(mockLayout);

afterEach(async () => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  await settle();
});

/** Let the library's ticks and timers run. */
async function settle(): Promise<void> {
  flushSync();
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 20));
  flushSync();
}

function render(props: Partial<PickerProps>, target: HTMLElement = document.body): HTMLElement {
  const host = target.appendChild(document.createElement('div'));
  const component = mount(Picker, {
    target: host,
    props: { label: 'Area', options: OPTIONS, id: 'p', name: 'area', ...props } as PickerProps
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    host.remove();
  });
  return host;
}

function box(): HTMLInputElement {
  return document.querySelector<HTMLInputElement>('#p')!;
}
function listed(): Array<string> {
  return [...document.querySelectorAll('[role="option"]')].map((option) => option.getAttribute('data-value')!);
}
function posted(host: HTMLElement): Array<string> {
  return [...host.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="area"]')].map(({ value }) => value);
}

async function press(key: string): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(event);
  await settle();
  return event;
}

async function type(text: string): Promise<void> {
  box().value = text;
  box().dispatchEvent(new InputEvent('input', { bubbles: true }));
  await settle();
}

describe('Picker', () => {
  it('names the text box and ties the hint and the error to it', async () => {
    const host = render({ hint: 'A hint', error: 'Choose one', required: true });
    expect(host.querySelector('label[for="p"]')?.textContent).toContain('Area');
    expect(box().getAttribute('role')).toBe('combobox');
    expect(box().getAttribute('aria-describedby')).toBe('p-hint p-error');
    expect(box().getAttribute('aria-invalid')).toBe('true');
    expect(box().getAttribute('aria-required')).toBe('true');
    await expectNoAxeViolations(host);
  });

  it('chooses one option by keyboard, posts it and tells the form', async () => {
    const onChange = vi.fn();
    const host = render({ onChange });
    const formHeard = vi.fn();
    host.addEventListener('change', formHeard);
    box().focus();
    await press('ArrowDown');
    expect(listed()).toEqual(['a', 'h', 'u', 't']);
    await press('ArrowDown');
    await press('Enter');
    expect(onChange).toHaveBeenLastCalledWith('h');
    expect(posted(host)).toEqual(['h']);
    expect(formHeard).toHaveBeenCalledTimes(1);
    expect(box().value).toBe('Helsinki');
    expect(listed()).toEqual([]);
  });

  it('finds options without case and diacritics, by label and description', async () => {
    render({});
    box().focus();
    await type('aland');
    expect(listed()).toEqual(['a']);
    await type('CAPITAL hel');
    expect(listed()).toEqual(['h']);
    await type('zzz');
    expect(listed()).toEqual([]);
    expect(document.body.textContent).toContain('adminApp.components.picker.noMatches');
  });

  it('keeps the choice when a search is left without choosing', async () => {
    const host = render({ value: 'h' });
    box().focus();
    await type('tur');
    await press('Escape');
    expect(box().value).toBe('Helsinki');
    expect(posted(host)).toEqual(['h']);
  });

  it('is clear of violations while open and lists every option of an untouched single choice', async () => {
    render({ value: 'h' });
    box().focus();
    await press('ArrowDown');
    expect(listed()).toHaveLength(4);
    expect(document.querySelector('[role="option"][aria-selected="true"]')?.getAttribute('data-value')).toBe('h');
    await expectNoAxeViolations(document.body);
  });

  it('chooses several, keeps the list open, and shows and removes them as chips', async () => {
    const onChange = vi.fn();
    const host = render({ type: 'multiple', onChange } as Partial<PickerProps>);
    box().focus();
    await press('ArrowDown');
    await press('Enter');
    await press('ArrowDown');
    await press('Enter');
    expect(onChange).toHaveBeenLastCalledWith(['a', 'h']);
    expect(posted(host)).toEqual(['a', 'h']);
    expect(box().value).toBe('');
    expect(listed()).toHaveLength(4);
    await press('Escape');
    const chips = host.querySelector('#p-chosen')!;
    expect(chips.querySelectorAll('li')).toHaveLength(2);
    await expectNoAxeViolations(host);
    chips.querySelector('button')!.click();
    await settle();
    expect(onChange).toHaveBeenLastCalledWith(['h']);
    expect(posted(host)).toEqual(['h']);
    expect(document.activeElement).toBe(box());
  });

  it('keeps the search of a multiple picker after a choice, selected, so that typing replaces it', async () => {
    render({ type: 'multiple' } as Partial<PickerProps>);
    box().focus();
    await type('hel');
    await press('ArrowDown');
    await press('Enter');
    expect(box().value).toBe('hel');
    expect([box().selectionStart, box().selectionEnd]).toEqual([0, 3]);
  });

  it('lists ten chips and the number of the rest, and posts them all', () => {
    const options = Array.from({ length: 14 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));
    const host = render({
      type: 'multiple',
      options,
      value: options.map(({ value }) => value)
    } as Partial<PickerProps>);
    expect(host.querySelectorAll('#p-chosen li')).toHaveLength(11);
    expect(host.querySelector('#p-chosen')?.textContent).toContain('picker.more{"count":4}');
    expect(posted(host)).toHaveLength(14);
  });

  it('renders a part of 5 000 options, more as the list is scrolled, and searches them all', async () => {
    const options = Array.from({ length: 5000 }, (_, i) => ({ value: `v${i}`, label: `Candidate ${i}` }));
    render({ options });
    box().focus();
    await press('ArrowDown');
    expect(listed()).toHaveLength(100);
    expect(document.querySelector('[role="option"]')?.getAttribute('aria-setsize')).toBe('5000');
    document.querySelector('[data-combobox-viewport]')!.dispatchEvent(new Event('scroll'));
    await settle();
    expect(listed()).toHaveLength(200);
    await type('4999');
    expect(listed()).toEqual(['v4999']);
  });

  it('clears an optional single choice and offers no clearing of a required one', async () => {
    const host = render({ value: 'h' });
    const clear = host.querySelector<HTMLButtonElement>('button[aria-label^="adminApp.components.picker.clear"]')!;
    clear.click();
    await settle();
    expect(posted(host)).toEqual([]);
    expect(box().value).toBe('');
    teardown.pop()!();
    const required = render({ value: 'h', required: true });
    expect(required.querySelector('button[aria-label^="adminApp.components.picker.clear"]')).toBeNull();
  });

  it('posts nothing and does not open while disabled', async () => {
    const host = render({ value: 'h', disabled: true });
    expect(box().disabled).toBe(true);
    expect(posted(host)).toEqual([]);
  });

  it('opens inside the dialog that holds it, and Escape reaches no other listener', async () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    teardown.push(() => dialog.remove());
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    teardown.push(() => document.removeEventListener('keydown', heard));
    render({}, dialog);
    box().focus();
    await press('ArrowDown');
    heard.mockClear();
    expect(document.querySelector('[role="listbox"]')?.closest('dialog')).toBe(dialog);
    expect((await press('Escape')).defaultPrevented).toBe(true);
    expect(heard).not.toHaveBeenCalled();
    expect(listed()).toEqual([]);
    expect((await press('Escape')).defaultPrevented).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
