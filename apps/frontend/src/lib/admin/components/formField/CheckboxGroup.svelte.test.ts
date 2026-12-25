/**
 * `CheckboxGroup.svelte`: the fieldset and its options, toggling, the indeterminate select-all row, the scroll region and the error line.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { CheckboxGroupProps } from './CheckboxGroup.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

const CheckboxGroup = (await import('./CheckboxGroup.svelte')).default;

const OPTIONS = [
  { value: 'a', label: 'Alpha', testId: 'opt-a' },
  { value: 'b', label: 'Beta', testId: 'opt-b' },
  { value: 'c', label: 'Gamma', testId: 'opt-c' }
];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: CheckboxGroupProps): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(CheckboxGroup, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function box(target: HTMLElement, testId: string): HTMLInputElement {
  return target.querySelector(`[data-testid="${testId}"]`) as HTMLInputElement;
}

describe('CheckboxGroup', () => {
  it('renders a fieldset with a legend and a named checkbox per option', async () => {
    const target = render({ legend: 'Letters', options: OPTIONS, name: 'letters', selected: ['b'] });
    const fieldset = target.querySelector('fieldset')!;
    expect(fieldset.querySelector('legend')?.textContent).toBe('Letters');
    const boxes = [...fieldset.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes.map((b) => [b.name, b.value, b.checked])).toEqual([
      ['letters', 'a', false],
      ['letters', 'b', true],
      ['letters', 'c', false]
    ]);
    expect(boxes.every((b) => b.classList.contains('checkbox-primary'))).toBe(true);
    await expectNoAxeViolations(target);
  });

  it("puts an option's row test id on the label that holds its checkbox and text", () => {
    const target = render({
      legend: 'Letters',
      options: OPTIONS.map((option) => ({ ...option, rowTestId: 'row' }))
    });
    const rows = [...target.querySelectorAll('[data-testid="row"]')];
    expect(rows.map((row) => [row.tagName, row.textContent?.trim()])).toEqual([
      ['LABEL', 'Alpha'],
      ['LABEL', 'Beta'],
      ['LABEL', 'Gamma']
    ]);
    expect(rows[1].querySelector('input[type="checkbox"]')).toBe(box(target, 'opt-b'));
  });

  it('updates the selection and calls onChange when an option is toggled', async () => {
    const onChange = vi.fn();
    const target = render({ legend: 'Letters', options: OPTIONS, onChange });
    box(target, 'opt-a').click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith(['a']);
    box(target, 'opt-c').click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c']);
    box(target, 'opt-a').click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith(['c']);
    expect(box(target, 'opt-c').checked).toBe(true);
    expect(box(target, 'opt-a').checked).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('sets the select-all row indeterminate while only some are checked, and checks or clears all', async () => {
    const onChange = vi.fn();
    const target = render({
      legend: 'Letters',
      options: OPTIONS,
      selected: ['a'],
      selectAll: { label: 'All letters', testId: 'all' },
      onChange
    });
    const all = box(target, 'all');
    expect(all.indeterminate).toBe(true);
    expect(all.checked).toBe(false);
    await expectNoAxeViolations(target);
    all.click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith(['a', 'b', 'c']);
    expect(all.indeterminate).toBe(false);
    expect(all.checked).toBe(true);
    all.click();
    flushSync();
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(box(target, 'opt-a').checked).toBe(false);
  });

  it('scrolls the options in a focusable region named by the legend, with the select-all row outside it', async () => {
    const target = render({
      legend: 'Letters',
      options: OPTIONS,
      id: 'g',
      scrollable: true,
      selectAll: { label: 'All letters', testId: 'all' }
    });
    const region = target.querySelector('div[tabindex="0"]') as HTMLElement;
    expect(region.getAttribute('aria-labelledby')).toBe('g-legend');
    expect(target.querySelector('legend')?.id).toBe('g-legend');
    expect(region.classList).toContain('max-h-[50vh]');
    expect(region.classList).toContain('overflow-y-auto');
    expect(region.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
    expect(region.contains(box(target, 'all'))).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('shows an error as an alert referenced by the fieldset', async () => {
    const target = render({
      legend: 'Letters',
      options: OPTIONS,
      id: 'g',
      hint: 'Pick some',
      error: 'Pick one',
      'aria-describedby': 'note'
    });
    const error = target.querySelector('#g-error')!;
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.textContent).toContain('Pick one');
    expect(target.querySelector('fieldset')?.getAttribute('aria-describedby')).toBe('g-hint g-error note');
    await expectNoAxeViolations(target);
  });
});
