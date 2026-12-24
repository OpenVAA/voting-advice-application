/**
 * `ReorderControls.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the handle, the two move buttons' names and disabled states by position, the move each sends, and no axe violation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ReorderControlsProps } from './ReorderControls.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const { ReorderControls } = await import('./index');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Partial<ReorderControlsProps> = {}) {
  const onmove = vi.fn();
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(ReorderControls, {
    target,
    props: { name: 'Taxes', kind: 'question', index: 0, count: 3, zone: 'category-1', onmove, ...props }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  function button(direction: 'up' | 'down'): HTMLButtonElement {
    return target.querySelector<HTMLButtonElement>(`[data-move="${direction}"]`)!;
  }
  return { target, onmove, up: button('up'), down: button('down') };
}

describe('ReorderControls', () => {
  it('renders an aria-hidden drag handle with its test id', () => {
    const { target } = render();
    const handle = target.querySelector('[data-testid="admin-questions-drag-handle"]');
    expect(handle?.tagName).toBe('SPAN');
    expect(handle?.getAttribute('aria-hidden')).toBe('true');
  });

  it('disables Move up at the first position', async () => {
    const { target, up, down } = render({ index: 0 });
    expect(up.disabled).toBe(true);
    expect(down.disabled).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('enables both buttons in the middle', async () => {
    const { target, up, down } = render({ index: 1 });
    expect(up.disabled).toBe(false);
    expect(down.disabled).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('disables Move down at the last position', async () => {
    const { target, up, down } = render({ index: 2 });
    expect(up.disabled).toBe(false);
    expect(down.disabled).toBe(true);
    await expectNoAxeViolations(target);
  });

  it('disables both buttons of an only item', () => {
    const { up, down } = render({ index: 0, count: 1 });
    expect(up.disabled).toBe(true);
    expect(down.disabled).toBe(true);
  });

  it('names a question’s buttons with the question messages', () => {
    const { up, down } = render({ index: 1 });
    expect(up.getAttribute('aria-label')).toBe('adminApp.questions.reorder.moveQuestionUp{"question":"Taxes"}');
    expect(down.getAttribute('aria-label')).toBe('adminApp.questions.reorder.moveQuestionDown{"question":"Taxes"}');
  });

  it('names a category’s buttons with the category messages', () => {
    const { up, down } = render({ index: 1, kind: 'category', name: 'Economy' });
    expect(up.getAttribute('aria-label')).toBe('adminApp.questions.reorder.moveCategoryUp{"category":"Economy"}');
    expect(down.getAttribute('aria-label')).toBe('adminApp.questions.reorder.moveCategoryDown{"category":"Economy"}');
  });

  it('marks each button with its direction, index and zone', () => {
    const { up, down } = render({ index: 1, zone: 'categories' });
    expect(up.dataset).toMatchObject({ move: 'up', index: '1', zone: 'categories' });
    expect(down.dataset).toMatchObject({ move: 'down', index: '1', zone: 'categories' });
  });

  it('sends the direction of the button pressed', () => {
    const { up, down, onmove } = render({ index: 1 });
    down.click();
    expect(onmove).toHaveBeenLastCalledWith('down');
    up.click();
    expect(onmove).toHaveBeenLastCalledWith('up');
    expect(onmove).toHaveBeenCalledTimes(2);
  });

  it('disables both buttons when disabled', () => {
    const { up, down, onmove } = render({ index: 1, disabled: true });
    expect(up.disabled).toBe(true);
    expect(down.disabled).toBe(true);
    down.click();
    expect(onmove).not.toHaveBeenCalled();
  });

  it('attaches the drag handle attachment to the handle', () => {
    const handle = vi.fn();
    const { target } = render({ handle });
    expect(handle).toHaveBeenCalledWith(target.querySelector('[data-testid="admin-questions-drag-handle"]'));
  });
});
