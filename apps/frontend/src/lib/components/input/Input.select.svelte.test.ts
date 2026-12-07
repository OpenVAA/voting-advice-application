/**
 * The `select` kind of `Input`: the combobox of `Select`, named by the input's label, whose prompt is its placeholder. The arrow keys move its highlighted option, which is the combobox's `aria-activedescendant`, and nothing is chosen until Enter or a click.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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
const LABEL = 'Category';
const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' }
];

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

function render(props: Partial<InputProps> & { onChange?: (value: unknown) => void } = {}): HTMLInputElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, {
    target,
    props: { type: 'select', id: ID, label: LABEL, options: OPTIONS, ...props } as InputProps
  });
  flushSync();
  return target.querySelector<HTMLInputElement>(`#${ID}`)!;
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
  await Promise.resolve();
  flushSync();
}

async function press(combobox: HTMLInputElement, key: string): Promise<void> {
  combobox.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  await settle();
}

describe('Input select — the combobox', () => {
  it('is a combobox named by the label, showing the prompt while nothing is chosen', () => {
    const combobox = render();

    expect(combobox.getAttribute('role')).toBe('combobox');
    expect(combobox.hasAttribute('aria-label')).toBe(false);
    expect(document.getElementById(combobox.getAttribute('aria-labelledby')!)?.textContent).toBe(LABEL);
    expect(combobox.placeholder).toBe('components.input.selectOne');
    expect(combobox.value).toBe('');
  });

  it('shows a placeholder the caller passed as the prompt', () => {
    expect(render({ placeholder: 'Pick one' }).placeholder).toBe('Pick one');
  });

  it('chooses nothing while the arrow keys move the highlight, and the highlighted option on Enter', async () => {
    const onChange = vi.fn();
    const combobox = render({ onChange });
    combobox.focus();
    await settle();

    await press(combobox, 'ArrowDown');
    await press(combobox, 'ArrowDown');

    expect(document.getElementById(combobox.getAttribute('aria-activedescendant')!)?.textContent?.trim()).toBe('B');
    expect(onChange).not.toHaveBeenCalled();

    await press(combobox, 'Enter');

    expect(onChange).toHaveBeenLastCalledWith('b');
    expect(combobox.value).toContain('B');
    expect(combobox.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(combobox);
  });

  it('shows the option the input starts with', () => {
    expect(render({ value: 'a' } as Partial<InputProps>).value).toContain('A');
  });

  it('offers a single option without choosing it', () => {
    const onChange = vi.fn();
    const combobox = render({ options: [OPTIONS[0]], onChange } as Partial<InputProps>);

    expect(combobox.getAttribute('role')).toBe('combobox');
    expect(combobox.value).toBe('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is disabled while locked', () => {
    expect(render({ locked: true }).disabled).toBe(true);
  });
});
