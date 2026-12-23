/**
 * `StepSlider`, mounted for real from the input library's barrel. Assertions are on the DOM.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Component } from 'svelte';

const { StepSlider } = await import('.');

const OPTIONS = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' }
];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(selected = 'medium') {
  const onchoose = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(StepSlider as Component<never>, {
    target,
    props: { label: 'Size', options: OPTIONS, selected, onchoose } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  const slider = target.querySelector<HTMLInputElement>('input[type="range"]')!;
  return { target, slider, onchoose };
}

/** Move the slider to a step's index as a pointer or a key would, firing `input`. */
function moveTo(slider: HTMLInputElement, index: number): void {
  slider.value = String(index);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('StepSlider', () => {
  it("is a slider over the steps' indices, named by its label and valued by the chosen step's label", () => {
    const { target, slider } = render();
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('2');
    expect(slider.step).toBe('1');
    expect(slider.value).toBe('1');
    expect(slider.getAttribute('aria-valuetext')).toBe('Medium');
    expect(target.querySelector(`label[for="${slider.id}"]`)?.textContent?.trim()).toBe('Size');
  });

  it("reports the step's value as soon as the slider moves onto it", () => {
    const { slider, onchoose } = render();
    moveTo(slider, 2);
    expect(onchoose).toHaveBeenCalledExactlyOnceWith('large');
  });

  it('reports nothing when the slider stays on the chosen step', () => {
    const { slider, onchoose } = render();
    moveTo(slider, 1);
    expect(onchoose).not.toHaveBeenCalled();
  });

  it('has no axe violations', async () => {
    const { target } = render();
    await expectNoAxeViolations(target);
  });
});
