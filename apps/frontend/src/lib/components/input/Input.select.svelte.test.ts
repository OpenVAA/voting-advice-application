/**
 * The prompt of a `select` `Input`. A disabled prompt shown as the chosen option opens the platform's menu on a dimmed item, which VoiceOver reads instead of the options; the prompt is therefore an enabled option with an empty value, shown only while nothing is chosen.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const ID = 'subject';
const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' }
];

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<InputProps> & { onChange?: (value: unknown) => void } = {}): HTMLSelectElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, {
    target,
    props: { type: 'select', id: ID, label: 'Category', options: OPTIONS, ...props } as InputProps
  });
  flushSync();
  return target.querySelector<HTMLSelectElement>(`#${ID}`)!;
}

describe('Input select — the prompt', () => {
  it('is an enabled option with an empty value, chosen while nothing is', () => {
    const select = render();

    const prompt = select.options[0];
    expect(prompt.textContent?.trim()).toBe('components.input.selectOne');
    expect(prompt.disabled).toBe(false);
    expect(prompt.value).toBe('');
    expect(select.selectedIndex).toBe(0);
  });

  it('is left out once an option is chosen, which the dropdown then shows', () => {
    const onChange = vi.fn();
    const select = render({ onChange });

    select.value = 'b';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();

    expect(onChange).toHaveBeenLastCalledWith('b');
    expect([...select.options].map((option) => option.value)).toEqual(['a', 'b']);
    expect(select.value).toBe('b');
  });

  it('is not offered when the input starts with a value', () => {
    const select = render({ value: 'a' } as Partial<InputProps>);

    expect([...select.options].map((option) => option.value)).toEqual(['a', 'b']);
    expect(select.selectedOptions[0].value).toBe('a');
  });
});
