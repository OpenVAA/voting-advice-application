/**
 * `QuestionWeightInput`, mounted for real. The component context is a stub whose `t` fills the English messages, so the accessible names and descriptions read as a voter hears them.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { QuestionWeightInputProps } from './QuestionWeightInput.type';

vi.mock('#lib/contexts/component/index.ts', () => {
  const messages: Record<string, (weight: unknown) => string> = {
    'questions.weights.legend': () => 'Importance',
    'questions.weights.label': (weight) => `${weight}×`,
    'questions.weights.description': (weight) =>
      `Weight ${weight}: this question counts ${weight} times as much as a question of normal importance.`,
    'questions.weights.yourWeight': (weight) => `Your importance: ${weight}`
  };
  return {
    getComponentContext: () => ({
      t: (key: string, params?: Record<string, unknown>) => messages[key]?.(params?.weight) ?? key,
      translate: (value: unknown) =>
        typeof value === 'string' ? value : ((value as Record<string, string> | undefined)?.en ?? ''),
      locale: 'en',
      locales: ['en'],
      darkMode: false
    })
  };
});

const QuestionWeightInput = (await import('./QuestionWeightInput.svelte')).default;

const OPTIONS = [{ weight: 0.5 }, { weight: 1 }, { weight: 2 }];

let target: HTMLElement;
let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the control with reactive props, returning the props and an `onChange` spy. */
function render(overrides: Partial<QuestionWeightInputProps> = {}) {
  const onChange = vi.fn();
  const props: QuestionWeightInputProps = $state({
    options: OPTIONS,
    selected: 1,
    name: 'questionWeight-q1',
    onChange,
    ...overrides
  });
  target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(QuestionWeightInput, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { props, onChange };
}

/** The radios. */
function radios(): Array<HTMLInputElement> {
  return [...target.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
}

/** A radio's accessible name: the text of the label that wraps it. */
function nameOf(radio: HTMLInputElement): string | undefined {
  return radio.closest('label')?.textContent?.trim();
}

/** The text of the element an element's `aria-describedby` names. */
function descriptionOf(element: Element): string | undefined {
  const id = element.getAttribute('aria-describedby');
  return id ? document.getElementById(id)?.textContent?.trim() : undefined;
}

/** Dispatch a keydown on an element, as the browser does on the focused one. */
function keydown(element: HTMLElement, key: string): void {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  flushSync();
}

describe('QuestionWeightInput in answer mode', () => {
  it('is a group named Importance of radios named by their labels, the chosen one checked', () => {
    render();
    const fieldset = target.querySelector('fieldset');
    expect(fieldset?.querySelector('legend')?.textContent?.trim()).toBe('Importance');
    expect(radios().map(nameOf)).toEqual(['0.5×', '1×', '2×']);
    expect(radios().map((radio) => radio.checked)).toEqual([false, true, false]);
    expect(radios().every((radio) => radio.dataset.testid === 'question-weight-option')).toBe(true);
  });

  it('describes each radio by its tooltip text', () => {
    render();
    for (const radio of radios()) {
      const description = descriptionOf(radio);
      expect(description).toBe(
        `Weight ${radio.value}: this question counts ${radio.value} times as much as a question of normal importance.`
      );
      expect(radio.closest('.tooltip')?.querySelector('.tooltip-content')?.textContent?.trim()).toBe(description);
    }
  });

  it('picks the next option with ArrowRight, calling onChange once', () => {
    const { onChange } = render();
    const [, normal, double] = radios();
    normal!.focus();
    keydown(normal!, 'ArrowRight');
    expect(document.activeElement).toBe(double);
    expect(double!.checked).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('picks the last option with End and the first with Home', () => {
    const { onChange } = render();
    const [half, normal, double] = radios();
    normal!.focus();
    keydown(normal!, 'End');
    expect(document.activeElement).toBe(double);
    expect(onChange).toHaveBeenLastCalledWith(2);
    keydown(double!, 'Home');
    expect(document.activeElement).toBe(half);
    expect(onChange).toHaveBeenLastCalledWith(0.5);
  });

  it('calls onChange with the weight of a radio the browser checks on Space or a pointer', () => {
    const { onChange } = render();
    const half = radios()[0]!;
    half.focus();
    half.checked = true;
    half.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(0.5);
  });

  it('follows the selected prop', () => {
    const { props } = render();
    props.selected = 0.5;
    flushSync();
    expect(radios().map((radio) => radio.checked)).toEqual([true, false, false]);
  });

  it('names a radio by its configured label', () => {
    render({ options: [{ weight: 1 }, { weight: 2, label: { en: 'Double' } }] });
    expect(radios().map(nameOf)).toEqual(['1×', 'Double']);
  });

  it('hides the tooltips on Escape until focus leaves the option', () => {
    render();
    const normal = radios()[1]!;
    const content = normal.closest('.tooltip')!.querySelector('.tooltip-content')!;
    normal.focus();
    keydown(normal, 'Escape');
    expect(content.classList.contains('hidden')).toBe(true);
    normal.blur();
    flushSync();
    expect(content.classList.contains('hidden')).toBe(false);
  });

  it('has no axe violations', async () => {
    render();
    await expectNoAxeViolations(target);
  });
});

describe('QuestionWeightInput in display mode', () => {
  it('shows the chosen weight as one line with its description and no radios', () => {
    render({ mode: 'display', selected: 2 });
    expect(radios()).toHaveLength(0);
    const line = target.querySelector<HTMLElement>('[tabindex="0"]')!;
    expect(line.textContent?.trim()).toBe('Your importance: 2×');
    expect(descriptionOf(line)).toBe(
      'Weight 2: this question counts 2 times as much as a question of normal importance.'
    );
  });

  it('has no axe violations', async () => {
    render({ mode: 'display', selected: 2 });
    await expectNoAxeViolations(target);
  });
});
