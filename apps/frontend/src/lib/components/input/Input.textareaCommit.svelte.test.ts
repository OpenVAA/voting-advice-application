/**
 * The two textarea kinds of `Input` with `commitOn: 'input'`: the text is reported once typing has paused, at once when the field is committed, and before the input is destroyed; a pending report goes to the `onChange` given when the text was typed, with the text as typed; a caller's own `oninput` is still called; and the default commit mode reports on `change` alone.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXTAREA_COMMIT_DELAY_MS } from './shared';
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

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  vi.useRealTimers();
});

/** Mount an `Input` whose props are getters over one raw state, so a case can replace a prop as a parent would. The values are handed over as they are, never as state proxies. */
function render(initial: Record<string, unknown>): (name: string, next: unknown) => void {
  let current = $state.raw<Record<string, unknown>>({ label: 'Text', ...initial });
  const props = Object.defineProperties(
    {},
    Object.fromEntries(Object.keys(current).map((key) => [key, { enumerable: true, get: () => current[key] }]))
  );
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, { target, props: props as InputProps });
  flushSync();
  return (name, next) => {
    current = { ...current, [name]: next };
    flushSync();
  };
}

function textarea(): HTMLTextAreaElement {
  const element = target.querySelector('textarea');
  if (!element) throw new Error('No textarea');
  return element;
}

/** Type `text` into the textarea, one input event per character. */
function type(text: string): void {
  const element = textarea();
  for (const character of text) {
    element.value += character;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }
  flushSync();
}

describe('Input textarea — commitOn input', () => {
  it('reports the text once typing has paused', () => {
    const onChange = vi.fn();
    render({ type: 'textarea', commitOn: 'input', value: '', onChange });
    type('abc');
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS - 1);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
  });

  it('reports at once when the field is committed, and not again when the pause ends', () => {
    const onChange = vi.fn();
    render({ type: 'textarea', commitOn: 'input', value: '', onChange });
    type('abc');
    textarea().dispatchEvent(new Event('change', { bubbles: true }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS * 2);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('reports a pending text when the input is destroyed', () => {
    const onChange = vi.fn();
    render({ type: 'textarea', commitOn: 'input', value: '', onChange });
    type('abc');
    unmount(component!);
    component = undefined;
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
  });

  it('reports to the onChange given when the text was typed, not to one that replaced it', () => {
    const first = vi.fn();
    const second = vi.fn();
    const setProp = render({ type: 'textarea', commitOn: 'input', value: '', onChange: first });
    type('abc');
    setProp('onChange', second);
    unmount(component!);
    component = undefined;
    expect(first).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenLastCalledWith('abc');
    expect(second).not.toHaveBeenCalled();
  });

  it('calls a caller’s oninput on every input event', () => {
    const oninput = vi.fn();
    render({ type: 'textarea', commitOn: 'input', value: '', oninput });
    type('ab');
    expect(oninput).toHaveBeenCalledTimes(2);
  });
});

describe('Input textarea-multilingual — commitOn input', () => {
  it('reports the typed locale over the other locales once typing has paused', () => {
    const onChange = vi.fn();
    render({ type: 'textarea-multilingual', commitOn: 'input', value: { en: '', fi: 'Teksti' }, onChange });
    type('abc');
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ en: 'abc', fi: 'Teksti' });
  });

  it('reports the text as typed, as a new object, when the value is replaced with older text meanwhile', () => {
    const onChange = vi.fn();
    const setProp = render({ type: 'textarea-multilingual', commitOn: 'input', value: { en: '' }, onChange });
    type('abc');
    const replaced = { en: '' };
    setProp('value', replaced);
    expect(textarea().value).toBe('abc');
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS);
    expect(onChange).toHaveBeenCalledTimes(1);
    const reported = onChange.mock.lastCall?.[0];
    expect(reported).toEqual({ en: 'abc' });
    expect(reported).not.toBe(replaced);
    flushSync();
    expect(textarea().value).toBe('abc');
  });

  it.each([['input'], ['change']])('calls a caller’s oninput on every input event (commitOn %s)', (commitOn) => {
    const oninput = vi.fn();
    render({ type: 'textarea-multilingual', commitOn, value: { en: '' }, oninput });
    type('ab');
    expect(oninput).toHaveBeenCalledTimes(2);
  });
});

describe('Input textarea — the default commit mode', () => {
  it('reports on change alone', () => {
    const onChange = vi.fn();
    render({ type: 'textarea', value: '', onChange });
    type('abc');
    vi.advanceTimersByTime(TEXTAREA_COMMIT_DELAY_MS * 2);
    expect(onChange).not.toHaveBeenCalled();
    textarea().dispatchEvent(new Event('change', { bubbles: true }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('abc');
  });

  it('calls a caller’s oninput on every input event', () => {
    const oninput = vi.fn();
    render({ type: 'textarea', value: '', oninput });
    type('ab');
    expect(oninput).toHaveBeenCalledTimes(2);
  });
});
