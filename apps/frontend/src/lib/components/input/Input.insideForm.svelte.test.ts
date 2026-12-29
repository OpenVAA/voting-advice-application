/**
 * The controls `Input` draws beside its fields inside a `<form>`: the translations toggle and the row and option buttons only change the input, so none of them submits the form it is placed in.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en', 'fi'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const TOGGLE = '[data-testid="multilingual-toggle"]';

let form: HTMLFormElement;
let component: ReturnType<typeof mount> | undefined;
let submits = 0;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  form?.remove();
  submits = 0;
});

/** Mount an `Input` as the only content of a form that counts its submissions. */
function renderInForm(props: Record<string, unknown>): HTMLFormElement {
  form = document.createElement('form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submits++;
  });
  document.body.appendChild(form);
  component = mount(Input, { target: form, props: { label: 'Label', ...props } as InputProps });
  flushSync();
  return form;
}

/** Press a control, then expect it to be a plain button that left the form unsubmitted. */
function expectPressWithoutSubmit(selector: string): void {
  const button = form.querySelector<HTMLButtonElement>(selector);
  if (!button) throw new Error(`No control ${selector}`);
  expect(button.type).toBe('button');
  button.click();
  flushSync();
  expect(submits).toBe(0);
}

describe('Input inside a form', () => {
  it('shows and hides the translations of a multilingual text without submitting the form', () => {
    renderInForm({ type: 'text-multilingual', value: { en: 'ACP' } });
    expectPressWithoutSubmit(TOGGLE);
    expect(form.querySelectorAll('input[type="text"]')).toHaveLength(2);
    expectPressWithoutSubmit(TOGGLE);
  });

  it('adds, moves and removes the rows of a multilingual multi-text without submitting the form', () => {
    renderInForm({ type: 'multiple-text-multilingual', value: [{ en: 'One' }, { en: 'Two' }] });
    // The rows have no buttons while the translations are shown.
    expectPressWithoutSubmit(TOGGLE);
    expectPressWithoutSubmit(TOGGLE);
    expectPressWithoutSubmit('[data-testid="multiple-text-add"]');
    expectPressWithoutSubmit('[data-testid="multiple-text-move-down"]');
    expectPressWithoutSubmit('[data-testid="multiple-text-move-up"]:not([disabled])');
    expectPressWithoutSubmit('[data-testid="multiple-text-remove"]');
  });

  it('moves and removes the options of an ordered multiple select without submitting the form', () => {
    renderInForm({
      type: 'select-multiple',
      ordered: true,
      options: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' }
      ],
      value: ['a', 'b']
    });
    expectPressWithoutSubmit('[data-testid="input-option-move-down"]');
    expectPressWithoutSubmit('[data-testid="input-option-move-up"]:not([disabled])');
    expectPressWithoutSubmit('[data-testid="input-option-remove"]');
  });
});
