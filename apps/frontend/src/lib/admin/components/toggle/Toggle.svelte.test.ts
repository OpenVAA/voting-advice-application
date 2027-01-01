/**
 * `Toggle.svelte`: a switch that turns at once without a question, and that stays as it was until a question is answered.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { ToggleProps } from './Toggle.type';

function t(key: string): string {
  return key;
}
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));

const { Toggle } = await import('./index');

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const QUESTION = {
  title: 'Withdraw the confirmation?',
  body: 'The candidate is hidden from voters.',
  action: 'Withdraw'
};

function render(given: Partial<ToggleProps> = {}) {
  const target = document.body.appendChild(document.createElement('main'));
  const props = $state<ToggleProps>({ label: 'Confirmed', checked: true, ...given });
  const component = mount(Toggle, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  const control = target.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  return { target, props, control };
}

async function press(control: HTMLInputElement): Promise<void> {
  control.click();
  flushSync();
  await tick();
  flushSync();
}

function confirmButton(): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>('dialog[open] button')].find(
    (button) => button.textContent?.trim() === QUESTION.action
  );
}

describe('Toggle', () => {
  it('is a switch that turns at once when nothing is asked', async () => {
    const onChange = vi.fn();
    const { control } = render({ onChange });
    expect(control.getAttribute('role')).toBe('switch');
    await press(control);
    expect(control.checked).toBe(false);
    expect(onChange).toHaveBeenCalledWith(false);
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  it('asks before it is turned off, stays on meanwhile, and turns when confirmed', async () => {
    const onChange = vi.fn();
    const { control } = render({ confirmOff: QUESTION, onChange });
    await press(control);
    expect(control.checked).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(document.querySelector('dialog[open]')?.textContent).toContain(QUESTION.body);
    confirmButton()!.click();
    flushSync();
    await tick();
    expect(onChange).toHaveBeenCalledWith(false);
    expect(control.checked).toBe(false);
  });

  it('asks nothing when turned on with only a question for turning off', async () => {
    const { control } = render({ checked: false, confirmOff: QUESTION });
    await press(control);
    expect(control.checked).toBe(true);
    expect(document.querySelector('dialog[open]')).toBeNull();
  });
});
