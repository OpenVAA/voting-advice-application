/**
 * `AutosaveStatus`: the status line of an autosaved field, empty while nothing is staged and one sentence for each other state, with "Saving…" held for its least time and a floating form that takes no room. Messages are their keys.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AutosaveState } from '#lib/contestant/utils/answerAutosave.svelte.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string, params?: { question?: string }) => (params?.question ? `${key} ${params.question}` : key),
    darkMode: false
  })
}));

const { AutosaveStatus, MIN_SAVING_MS } = await import('.');

const QUESTION = 'Your website';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  vi.useRealTimers();
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(status: AutosaveState, onSaveAgain?: () => void): HTMLElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(AutosaveStatus, { target, props: { status, questionName: QUESTION, onSaveAgain } });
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
    ['changed', 'contestantApp.common.autosave.changed'],
    ['answerOutsideLimit', `contestantApp.common.answerOutsideLimit ${QUESTION}`]
  ] as const)('says %s', (status, text) => {
    const line = render(status);
    expect(line.getAttribute('role')).toBe('status');
    expect(line.getAttribute('data-status')).toBe(status);
    expect(line.textContent?.trim()).toBe(text);
  });

  it.each(['failed', 'changed'] as const)(
    'offers one save-again button while %s, outside the status region, which saves again',
    (status) => {
      const onSaveAgain = vi.fn();
      const line = render(status, onSaveAgain);
      const buttons = target.querySelectorAll<HTMLButtonElement>('[data-testid="contestant-autosave-save-again"]');
      expect(buttons).toHaveLength(1);
      expect(line.contains(buttons[0])).toBe(false);
      expect(buttons[0].textContent?.trim()).toBe('contestantApp.common.autosave.saveAgain');
      buttons[0].click();
      expect(onSaveAgain).toHaveBeenCalledTimes(1);
    }
  );

  it.each(['idle', 'saving', 'saved', 'answerOutsideLimit'] as const)(
    'offers no save-again button while %s',
    (status) => {
      render(status, vi.fn());
      expect(target.querySelector('[data-testid="contestant-autosave-save-again"]')).toBeNull();
    }
  );
});

describe('AutosaveStatus — the least time of "Saving…"', () => {
  /** Mount the line with a status a case changes, and return the line and the setter. */
  function renderLive(initial: AutosaveState): { line: () => HTMLElement; set: (status: AutosaveState) => void } {
    const props = $state({ status: initial, questionName: QUESTION });
    target = document.createElement('div');
    document.body.appendChild(target);
    component = mount(AutosaveStatus, { target, props });
    flushSync();
    return {
      line: () => target.querySelector<HTMLElement>('[data-testid="contestant-autosave-status"]')!,
      set: (status) => {
        props.status = status;
        flushSync();
      }
    };
  }

  it('keeps saying "Saving…" until its least time is up when the save ends sooner, then says that it is saved', () => {
    vi.useFakeTimers();
    const { line, set } = renderLive('idle');

    set('saving');
    vi.advanceTimersByTime(50);
    set('saved');
    expect(line().getAttribute('data-status')).toBe('saving');

    vi.advanceTimersByTime(MIN_SAVING_MS - 51);
    flushSync();
    expect(line().getAttribute('data-status')).toBe('saving');

    vi.advanceTimersByTime(1);
    flushSync();
    expect(line().getAttribute('data-status')).toBe('saved');
    expect(line().textContent?.trim()).toBe('contestantApp.common.autosave.saved');
  });

  it('shows the next state at once when the save took longer than the least time', () => {
    vi.useFakeTimers();
    const { line, set } = renderLive('saving');

    vi.advanceTimersByTime(MIN_SAVING_MS + 100);
    set('failed');

    expect(line().getAttribute('data-status')).toBe('failed');
  });

  it('starts the least time again for a save that starts while the line still says "Saving…"', () => {
    vi.useFakeTimers();
    const { line, set } = renderLive('saving');

    vi.advanceTimersByTime(MIN_SAVING_MS - 100);
    set('saved');
    vi.advanceTimersByTime(50);
    set('saving');
    set('saved');
    vi.advanceTimersByTime(MIN_SAVING_MS - 1);
    flushSync();
    expect(line().getAttribute('data-status')).toBe('saving');

    vi.advanceTimersByTime(1);
    flushSync();
    expect(line().getAttribute('data-status')).toBe('saved');
  });
});

describe('AutosaveStatus — the saved state and the floating form', () => {
  it('marks a saved text with a check icon hidden from assistive technology', () => {
    const line = render('saved');
    const icon = line.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });

  function renderFloating(status: AutosaveState): HTMLElement {
    target = document.createElement('div');
    document.body.appendChild(target);
    component = mount(AutosaveStatus, {
      target,
      props: { status, questionName: QUESTION, floating: true, onSaveAgain: vi.fn() }
    });
    flushSync();
    return target.querySelector<HTMLElement>('[data-testid="contestant-autosave-status"]')!;
  }

  it.each(['idle', 'saving', 'saved'] as const)('takes no room and is aligned to the end while %s', (status) => {
    const line = renderFloating(status);
    expect(line.classList.contains('h-0')).toBe(true);
    expect(line.classList.contains('justify-end')).toBe(true);
    expect(line.getAttribute('role')).toBe('status');
  });

  it.each(['failed', 'changed', 'answerOutsideLimit'] as const)('takes its room while %s', (status) => {
    const line = renderFloating(status);
    expect(line.classList.contains('h-0')).toBe(false);
  });

  it.each(['saving', 'saved'] as const)('uses the label style while %s', (status) => {
    const line = render(status);
    expect(line.classList.contains('small-label')).toBe(true);
    expect(line.classList.contains('text-warning')).toBe(false);
  });

  it.each(['failed', 'changed', 'answerOutsideLimit'] as const)(
    'sets the sentence in sentence-case small text in the warning colour while %s',
    (status) => {
      const line = render(status);
      expect(line.classList.contains('small-label')).toBe(false);
      expect(line.classList.contains('text-sm')).toBe(true);
      expect(line.classList.contains('text-warning')).toBe(true);
    }
  );
});
