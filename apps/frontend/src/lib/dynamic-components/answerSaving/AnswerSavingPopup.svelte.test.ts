/**
 * `AnswerSavingPopup`, mounted for real against a fake voter context: when it opens, and what each way of closing it does.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import AnswerSavingPopup from './AnswerSavingPopup.svelte';

const { choose, track, fake } = vi.hoisted(() => ({
  choose: vi.fn(),
  track: vi.fn(),
  fake: {
    prompt: 'popup',
    choice: undefined as string | undefined,
    popup: undefined as object | undefined,
    questions: [{}] as Array<object>,
    route: ''
  }
}));

vi.mock('$app/state', () => ({
  page: {
    get route() {
      return { id: fake.route };
    }
  }
}));

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    t: (key: string) => key,
    track,
    get opinionQuestions() {
      return fake.questions;
    },
    get appSettings() {
      return { answerSaving: { prompt: fake.prompt, saveByDefault: false } };
    },
    answerSaving: {
      get choice() {
        return fake.choice;
      },
      savesToDevice: false,
      expiry: { type: 'never' },
      choose
    },
    popupQueue: {
      get current() {
        return fake.popup;
      }
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

let teardown: (() => void) | undefined;

function render(): (testId: string) => HTMLElement | null {
  const component = mount(AnswerSavingPopup, { target: document.body });
  flushSync();
  teardown = () => unmount(component);
  return (testId) => document.querySelector(`[data-testid="voter-answer-saving-${testId}"]`);
}

beforeEach(() => {
  Object.assign(fake, {
    prompt: 'popup',
    choice: undefined,
    popup: undefined,
    questions: [{}],
    route: '/(voters)/(located)/questions/[questionId]'
  });
  choose.mockReset();
  track.mockReset();
});
afterEach(() => {
  teardown?.();
  teardown = undefined;
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('AnswerSavingPopup', () => {
  it('opens on the question pages while the voter has not chosen, and records that it was shown', () => {
    expect(render()('popup')).not.toBeNull();
    expect(track).toHaveBeenCalledExactlyOnceWith('answerSaving_shown', { from: 'popup' });
  });

  it('is a group named by its question, with no accessibility violation', async () => {
    const popup = render()('popup')!;
    expect(popup.getAttribute('role')).toBe('group');
    expect(document.getElementById(popup.getAttribute('aria-labelledby')!)?.textContent).toBe(
      'components.answerSaving.ask.title'
    );
    await expectNoAxeViolations(popup);
  });

  it('is announced by a status region that holds no button and is emptied when the popup closes', () => {
    vi.useFakeTimers();
    const find = render();
    const status = find('popup-status')!;
    expect(status.textContent).toBe('');
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(status.textContent).toContain('components.answerSaving.ask.title');
    expect(status.querySelector('button')).toBeNull();
    find('popup-close')!.click();
    flushSync();
    expect(status.textContent).toBe('');
  });

  it.each([
    ['the setting is another one', { prompt: 'beforeQuestions' }],
    ['the voter has chosen', { choice: 'session' }],
    ['a modal popup is open', { popup: {} }],
    ['there are no questions', { questions: [] }],
    ['the page is not a question page', { route: '/(voters)/(located)/results' }]
  ])('stays closed when %s', (_case, state) => {
    Object.assign(fake, state);
    expect(render()('popup')).toBeNull();
    expect(track).not.toHaveBeenCalled();
  });

  it.each([
    ['save', 'device'],
    ['dont-save', 'session']
  ])('records the choice of the %s button', (button, choice) => {
    render()(button)!.click();
    expect(choose).toHaveBeenCalledExactlyOnceWith(choice, 'popup');
  });

  it('closes without a choice by its close button and by Escape', () => {
    let find = render();
    find('popup-close')!.click();
    flushSync();
    expect(find('popup')).toBeNull();
    teardown?.();
    find = render();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    expect(find('popup')).toBeNull();
    expect(choose).not.toHaveBeenCalled();
  });

  it.each([
    ['inside the popup, moves focus to the heading', 'popup-close', 'H1'],
    ['outside it, leaves focus where it is', undefined, 'INPUT']
  ])('on Escape pressed %s', async (_case, focused, expected) => {
    document.body.innerHTML = '<h1 tabindex="-1">Question</h1><input />';
    const find = render();
    (focused ? find(focused) : document.querySelector('input'))!.focus();
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(find('popup')).toBeNull();
    if (focused) await vi.waitFor(() => expect(document.activeElement?.tagName).toBe(expected));
    else expect(document.activeElement?.tagName).toBe(expected);
  });
});
