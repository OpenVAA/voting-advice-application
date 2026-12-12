/**
 * `RadioGroup`, mounted for real from the input library's barrel.
 *
 * `selected` and `error` are handed over as accessor pairs, which is what a `bind:` at a call site compiles to, so that a write the group makes reaches the parent. Assertions are on the DOM rather than on component state.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { RadioGroup } = await import('.');

const OPTIONS = [
  { value: 'first', label: 'First' },
  { value: 'second', label: 'Second' }
];
const ERROR = 'Choose one';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

type Harness = {
  target: HTMLElement;
  parent: { selected: string | undefined; error: string | undefined };
  exports: { focusFirst: () => void };
};

function render(props: Record<string, unknown> = {}): Harness {
  const parent = $state({
    selected: props.selected as string | undefined,
    error: props.error as string | undefined
  });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(RadioGroup as Component<never>, {
    target,
    props: {
      legend: 'The legend',
      name: 'choice',
      options: OPTIONS,
      ...props,
      get selected() {
        return parent.selected;
      },
      set selected(next: string | undefined) {
        parent.selected = next;
      },
      get error() {
        return parent.error;
      },
      set error(next: string | undefined) {
        parent.error = next;
      }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, parent, exports: component as unknown as Harness['exports'] };
}

function radiosOf(target: HTMLElement): Array<HTMLInputElement> {
  return [...target.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
}

function choose(radio: HTMLInputElement): void {
  radio.click();
  flushSync();
}

describe('RadioGroup — structure', () => {
  it('renders one fieldset named by its legend, with one native radio per option in the order given', () => {
    const { target } = render();

    const fieldset = target.querySelector('fieldset');
    expect(fieldset?.firstElementChild?.tagName).toBe('LEGEND');
    expect(fieldset?.firstElementChild?.textContent?.trim()).toBe('The legend');
    const radios = radiosOf(target);
    expect(radios.map((radio) => radio.value)).toEqual(['first', 'second']);
    for (const radio of radios) expect(radio.name).toBe('choice');
    expect(radios.map((radio) => radio.closest('label')?.textContent?.trim())).toEqual(['First', 'Second']);
  });

  it('merges the caller’s classes and passes per-option attributes to the blocks and the radios', () => {
    const { target } = render({
      class: 'caller-class',
      'data-testid': 'group',
      legendProps: { class: 'legend-class' },
      optionProps: (value: string) => ({ 'data-option': value }),
      radioProps: (value: string) => ({ 'data-radio': value })
    });

    const fieldset = target.querySelector('fieldset');
    expect(fieldset?.classList.contains('caller-class')).toBe(true);
    expect(fieldset?.classList.contains('flex')).toBe(true);
    expect(fieldset?.getAttribute('data-testid')).toBe('group');
    expect(target.querySelector('legend')?.classList.contains('legend-class')).toBe(true);
    const radio = target.querySelector<HTMLInputElement>('[data-option="second"] [data-radio="second"]');
    expect(radio?.value).toBe('second');
  });

  it('has nothing chosen on arrival and gives no element a role', () => {
    const { target, parent } = render();

    expect(radiosOf(target).some((radio) => radio.checked)).toBe(false);
    expect(parent.selected).toBeUndefined();
    expect(target.querySelector('[role]')).toBeNull();
  });
});

describe('RadioGroup — choosing', () => {
  it('hands the parent the chosen value and calls `onchoose` with it', () => {
    const onchoose = vi.fn();
    const { target, parent } = render({ onchoose });

    choose(radiosOf(target)[1]);

    expect(parent.selected).toBe('second');
    expect(onchoose).toHaveBeenCalledExactlyOnceWith('second');
  });

  it('renders the `option` snippet under the chosen option alone, inside its block', () => {
    const option = createRawSnippet<[string]>((value) => ({
      render: () => `<p data-under="${value()}">under</p>`
    }));
    const { target } = render({ option, optionProps: (value: string) => ({ 'data-option': value }) });

    expect(target.querySelector('[data-under]')).toBeNull();
    choose(radiosOf(target)[0]);

    const under = target.querySelectorAll('[data-under]');
    expect(under).toHaveLength(1);
    expect(under[0].closest('[data-option]')?.getAttribute('data-option')).toBe('first');
  });

  it('focuses the first radio on `focusFirst()`', () => {
    const { target, exports } = render();

    exports.focusFirst();

    expect(document.activeElement).toBe(radiosOf(target)[0]);
  });
});

describe('RadioGroup — the error', () => {
  it('renders no error and no description without one', () => {
    const { target } = render();

    expect(target.querySelector('[aria-live="assertive"] > *')).toBeNull();
    expect(target.querySelector('fieldset')?.hasAttribute('aria-describedby')).toBe(false);
  });

  it('renders the error in a live region, named as the fieldset’s description, after the caller’s', () => {
    const { target } = render({ error: ERROR, id: 'group-id', 'aria-describedby': 'hint', errorTestId: 'group-error' });

    const alert = target.querySelector('[aria-live="assertive"] > *');
    expect(alert?.textContent).toContain(ERROR);
    expect(alert?.id).toBe('group-id-error');
    expect(alert?.getAttribute('data-testid')).toBe('group-error');
    const fieldset = target.querySelector('fieldset');
    expect(fieldset?.id).toBe('group-id');
    expect(fieldset?.getAttribute('aria-describedby')).toBe('hint group-id-error');
  });

  it('clears a bound error when an option is chosen', () => {
    const { target, parent } = render({ error: ERROR });

    choose(radiosOf(target)[0]);

    expect(parent.error).toBeUndefined();
    expect(target.querySelector('[aria-live="assertive"] > *')).toBeNull();
  });
});

describe('RadioGroup — the keyboard', () => {
  /**
   * Dispatch a keydown on a radio, as the browser does on the focused one.
   * @returns The dispatched event.
   */
  function press(radio: HTMLInputElement, key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    radio.dispatchEvent(event);
    flushSync();
    return event;
  }

  it('moves to the next and previous option with the arrow keys, choosing it and wrapping at either end', () => {
    const onchoose = vi.fn();
    const { target, parent } = render({ onchoose });
    const [first, second] = radiosOf(target);

    expect(press(first, 'ArrowDown').defaultPrevented).toBe(true);
    expect(parent.selected).toBe('second');
    expect(document.activeElement).toBe(second);

    press(second, 'ArrowDown');
    expect(parent.selected).toBe('first');
    expect(document.activeElement).toBe(first);

    press(first, 'ArrowUp');
    expect(parent.selected).toBe('second');
    press(second, 'ArrowLeft');
    expect(parent.selected).toBe('first');
    press(first, 'ArrowRight');
    expect(parent.selected).toBe('second');
    expect(onchoose.mock.calls.map(([value]) => value)).toEqual(['second', 'first', 'second', 'first', 'second']);
  });

  it('keeps moving while content is open under the chosen option', () => {
    const option = createRawSnippet(() => ({ render: () => '<div><input type="text" /></div>' }));
    const { target, parent } = render({ option });
    const [first] = radiosOf(target);
    choose(first);

    press(first, 'ArrowDown');
    expect(parent.selected).toBe('second');
  });

  it('moves to the first and last option with Home and End', () => {
    const { target, parent } = render();
    const [first, second] = radiosOf(target);

    press(first, 'End');
    expect(parent.selected).toBe('second');
    press(second, 'Home');
    expect(parent.selected).toBe('first');
  });

  it('chooses the focused option with Enter when the radios belong to no form', () => {
    const { target, parent } = render();
    const [first] = radiosOf(target);

    expect(press(first, 'Enter').defaultPrevented).toBe(true);
    expect(parent.selected).toBe('first');
    expect(first.checked).toBe(true);
  });

  it('leaves Enter to the form when the radios belong to one', () => {
    const form = document.body.appendChild(document.createElement('form'));
    teardown.push(() => form.remove());
    const { target, parent } = render();
    form.appendChild(target);
    const [first] = radiosOf(target);

    expect(press(first, 'Enter').defaultPrevented).toBe(false);
    expect(parent.selected).toBeUndefined();
  });

  it('leaves keys with a modifier and other keys alone', () => {
    const { target, parent } = render();
    const [first] = radiosOf(target);

    expect(press(first, 'a').defaultPrevented).toBe(false);
    const withModifier = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      altKey: true,
      bubbles: true,
      cancelable: true
    });
    first.dispatchEvent(withModifier);
    flushSync();
    expect(withModifier.defaultPrevented).toBe(false);
    expect(parent.selected).toBeUndefined();
  });
});
