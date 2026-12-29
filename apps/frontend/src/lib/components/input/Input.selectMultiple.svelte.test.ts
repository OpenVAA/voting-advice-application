/**
 * A `select-multiple` `Input` mounted through a spread of a `$derived` props object, as `QuestionInput` mounts it.
 *
 * A spread with no `value` resets the unbound bindable `value` to `undefined` on every later prop change, so the effect that derives the selected and unselected options must accept a missing value. An id that no option carries is dropped from the selected list.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputProps } from './Input.type';

const { i18n } = vi.hoisted(() => ({
  i18n: { locale: 'en', locales: ['en'] as ReadonlyArray<string> }
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    get locale() {
      return i18n.locale;
    },
    get locales() {
      return i18n.locales;
    },
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const SpreadInputHarness = (await import('./__tests__/SpreadInputHarness.svelte')).default;

/** The Remove button of a selected option. Its title is the translation key, because the mocked `t` returns keys. */
const REMOVE_OPTION = '[data-testid="input-option-remove"]';

const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' }
];

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
let errors: Array<unknown>;
function collectError(e: ErrorEvent): void {
  errors.push(e.error ?? e.message);
}

function mountHarness(initial: InputProps): (label: string) => void {
  errors = [];
  window.addEventListener('error', collectError);
  target = document.createElement('div');
  document.body.appendChild(target);
  let setLabel: ((label: string) => void) | undefined;
  component = mount(SpreadInputHarness, {
    target,
    props: { initial, onReady: (setter: (label: string) => void) => (setLabel = setter) }
  });
  flushSync();
  if (!setLabel) throw new Error('The harness did not report its label setter.');
  return setLabel;
}

afterEach(() => {
  window.removeEventListener('error', collectError);
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('Input select-multiple mounted through a spread props object', () => {
  it.each([
    ['ordered', true],
    ['unordered', false]
  ])('survives a prop change with no value (%s)', async (_name, ordered) => {
    const setLabel = mountHarness({ type: 'select-multiple', ordered, options: OPTIONS, label: 'L' } as InputProps);
    setLabel('L2');
    expect(() => flushSync()).not.toThrow();
    expect(errors).toEqual([]);
    target.querySelector<HTMLInputElement>('[role="combobox"]')!.focus();
    await tick();
    flushSync();
    const optionLabels = Array.from(target.querySelectorAll('[role="option"]')).map((o) => o.textContent?.trim());
    expect(optionLabels).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('shows a locked ordered selection as a list named by the label, in its order', () => {
    mountHarness({
      type: 'select-multiple',
      ordered: true,
      locked: true,
      options: OPTIONS,
      label: 'L',
      value: ['b', 'a']
    } as InputProps);

    const list = target.querySelector('ol[role="list"]');
    expect(target.querySelector(`#${CSS.escape(list!.getAttribute('aria-labelledby')!)}`)?.textContent).toBe('L');
    const items = [...list!.querySelectorAll('li [data-testid="input-option-selected"]')];
    expect(items.map((item) => item.textContent)).toEqual(['B', 'A']);
  });

  it('drops an id that no option carries', () => {
    mountHarness({
      type: 'select-multiple',
      ordered: true,
      options: OPTIONS,
      label: 'L',
      value: ['a', 'zzz']
    } as InputProps);
    expect(errors).toEqual([]);
    const selected = target.querySelectorAll(REMOVE_OPTION);
    expect(selected).toHaveLength(1);
    expect(selected[0].closest('[data-ranked-item]')?.textContent).toContain('A');
  });
});
