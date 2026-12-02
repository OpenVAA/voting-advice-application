/**
 * `AutosaveStatus`: the status line of an autosaved field, empty while nothing is staged and one sentence for each other state. Messages are their keys.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AutosaveState } from '#lib/contestant/utils/answerAutosave.svelte.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { AutosaveStatus } = await import('.');

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(status: AutosaveState, onSaveAgain?: () => void): HTMLElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(AutosaveStatus, { target, props: { status, onSaveAgain } });
  flushSync();
  const line = target.querySelector<HTMLElement>('[data-testid="contestant-autosave-status"]');
  if (!line) throw new Error('No status line');
  return line;
}

describe('AutosaveStatus', () => {
  it('renders an empty status region while idle', () => {
    const line = render('idle');
    expect(line.getAttribute('role')).toBe('status');
    expect(line.getAttribute('data-status')).toBe('idle');
    expect(line.textContent?.trim()).toBe('');
  });

  it.each([
    ['saving', 'contestantApp.common.autosave.saving'],
    ['saved', 'contestantApp.common.autosave.saved'],
    ['failed', 'contestantApp.common.autosave.failed'],
    ['changed', 'contestantApp.common.autosave.changed']
  ] as const)('says %s', (status, text) => {
    const line = render(status);
    expect(line.getAttribute('role')).toBe('status');
    expect(line.getAttribute('data-status')).toBe(status);
    expect(line.textContent?.trim()).toBe(text);
  });

  it('offers one save-again button while changed, outside the status region, which saves again', () => {
    const onSaveAgain = vi.fn();
    const line = render('changed', onSaveAgain);
    const buttons = target.querySelectorAll<HTMLButtonElement>('[data-testid="contestant-autosave-save-again"]');
    expect(buttons).toHaveLength(1);
    expect(line.contains(buttons[0])).toBe(false);
    expect(buttons[0].textContent?.trim()).toBe('contestantApp.common.autosave.saveAgain');
    buttons[0].click();
    expect(onSaveAgain).toHaveBeenCalledTimes(1);
  });

  it.each(['idle', 'saving', 'saved', 'failed'] as const)('offers no save-again button while %s', (status) => {
    render(status, vi.fn());
    expect(target.querySelector('[data-testid="contestant-autosave-save-again"]')).toBeNull();
  });
});
