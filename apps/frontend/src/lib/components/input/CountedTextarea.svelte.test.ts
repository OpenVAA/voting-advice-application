/**
 * `CountedTextarea`, mounted for real from the input library's barrel. The bindable props are handed over as accessor pairs, which is what a `bind:` at a call site compiles to.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { CountedTextarea } from '.';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the component and return its target, its textarea and what it bound. */
function render(props: Record<string, unknown> = {}) {
  const parent = $state<{ value: string; element: HTMLTextAreaElement | undefined }>({
    value: '',
    element: undefined
  });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(CountedTextarea, {
    target,
    props: {
      label: 'Message',
      maxlength: 10,
      counterText: (remaining: number) => `${remaining} left`,
      ...props,
      get value() {
        return parent.value;
      },
      set value(next: string) {
        parent.value = next;
      },
      get element() {
        return parent.element;
      },
      set element(next: HTMLTextAreaElement | undefined) {
        parent.element = next;
      }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, parent, textarea: target.querySelector('textarea')! };
}

describe('CountedTextarea', () => {
  it('is named by its visible label, capped and described by its counter', async () => {
    const { target, textarea } = render({ id: 'message', 'aria-describedby': 'message-hint' });

    expect(target.querySelector('label')!.getAttribute('for')).toBe('message');
    expect(textarea.id).toBe('message');
    expect(textarea.getAttribute('maxlength')).toBe('10');
    expect(textarea.getAttribute('aria-describedby')).toBe('message-hint message-counter');
    expect(target.querySelector('[id="message-counter"]')!.textContent).toBe('10 left');
    await expectNoAxeViolations(render().target);
  });

  it('takes the text in and counts what is left on every keystroke', () => {
    const { target, parent, textarea } = render();

    textarea.value = 'abc';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(parent.value).toBe('abc');
    expect(target.textContent).toContain('7 left');

    parent.value = 'abcde';
    flushSync();

    expect(textarea.value).toBe('abcde');
    expect(target.textContent).toContain('5 left');
  });

  it('hands over its element and passes on the attributes and the class of the caller', () => {
    const { parent, textarea } = render({ readonly: true, class: 'resize-y', 'data-testid': 'message' });

    expect(parent.element).toBe(textarea);
    expect(textarea.readOnly).toBe(true);
    expect(textarea.dataset.testid).toBe('message');
    for (const name of ['vaa-control-edge', 'w-full', 'resize-y']) expect(textarea.classList).toContain(name);
  });
});
