/**
 * The `number` kind leaves its field alone while the user steps or types a value.
 *
 * A screen reader reads a number field's new value when the user steps it with the arrow keys. A script that writes the field's `value` in the middle of that step replaces what the platform just changed, and the value goes unread. The field is written only when the value it shows is not the input's value.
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

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Record<string, unknown>): HTMLInputElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, { target, props: { type: 'number', label: 'Age', id: ID, ...props } as InputProps });
  flushSync();
  const field = target.querySelector<HTMLInputElement>(`#${ID}`);
  if (!field) throw new Error('The number field is not rendered.');
  return field;
}

/** Record every write to the field's `value` from here on, still writing it. */
function recordWrites(field: HTMLInputElement): Array<unknown> {
  const writes = new Array<unknown>();
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
  Object.defineProperty(field, 'value', {
    configurable: true,
    get() {
      return descriptor.get!.call(this);
    },
    set(next: unknown) {
      writes.push(next);
      descriptor.set!.call(this, next);
    }
  });
  return writes;
}

/** Step the field to `text` as a browser does on an arrow key: the platform writes the field, then fires `input` and `change`. */
function step(field: HTMLInputElement, text: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
  descriptor.set!.call(field, text);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('Input number', () => {
  it('shows its value', () => {
    expect(render({ value: 3 }).value).toBe('3');
  });

  it('hands a stepped value to onChange as a number and does not write the field', () => {
    const onChange = vi.fn();
    const field = render({ value: 3, onChange });
    const writes = recordWrites(field);

    step(field, '4');
    step(field, '5');

    expect(onChange).toHaveBeenNthCalledWith(1, 4);
    expect(onChange).toHaveBeenLastCalledWith(5);
    expect(writes).toEqual([]);
    expect(field.value).toBe('5');
  });

  it('keeps a typed form of the value as typed', () => {
    const onChange = vi.fn();
    const field = render({ value: 3, onChange });
    const writes = recordWrites(field);

    step(field, '4.50');

    expect(onChange).toHaveBeenLastCalledWith(4.5);
    expect(writes).toEqual([]);
    expect(field.value).toBe('4.50');
  });

  it('shows a value its caller sets', () => {
    target = document.createElement('div');
    document.body.appendChild(target);
    const props = $state({ type: 'number', label: 'Age', id: ID, value: 3 } as InputProps);
    component = mount(Input, { target, props });
    flushSync();

    props.value = 7;
    flushSync();

    expect(target.querySelector<HTMLInputElement>(`#${ID}`)?.value).toBe('7');
  });

  it('hands a cleared field to onChange as no value', () => {
    const onChange = vi.fn();
    const field = render({ value: 3, onChange });

    step(field, '');

    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(field.value).toBe('');
  });
});

describe('Input — an entry the browser cannot read', () => {
  /** Mark the field's entry as one the browser cannot read, as it does for text typed into a number or date field. */
  function markBadInput(field: HTMLInputElement): void {
    Object.defineProperty(field, 'validity', { configurable: true, get: () => ({ badInput: true, valid: false }) });
  }

  it.each([
    ['number', 'components.input.error.invalidNumber'],
    ['date', 'components.input.error.invalidDate']
  ])('refuses it in a %s field with an error and reports no change', (type, key) => {
    const onChange = vi.fn();
    const field = render({ type, onChange });
    markBadInput(field);

    field.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();

    expect(onChange).not.toHaveBeenCalled();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(target.querySelector('[aria-live="assertive"] > *')?.textContent).toContain(key);
  });
});

describe('Input — the range of a number', () => {
  it.each([
    ['0', 'components.input.error.numberTooSmall'],
    ['11', 'components.input.error.numberTooLarge']
  ])('refuses %s outside 1 to 10 with an error and reports no change', (text, key) => {
    const onChange = vi.fn();
    const field = render({ min: 1, max: 10, onChange });

    step(field, text);

    expect(onChange).not.toHaveBeenCalled();
    expect(target.querySelector('[aria-live="assertive"] > *')?.textContent).toContain(key);
  });

  it('takes a number at either end and a cleared field', () => {
    const onChange = vi.fn();
    const field = render({ min: 1, max: 10, onChange });

    for (const text of ['1', '10', '']) step(field, text);

    expect(onChange.mock.calls).toEqual([[1], [10], [undefined]]);
  });
});
