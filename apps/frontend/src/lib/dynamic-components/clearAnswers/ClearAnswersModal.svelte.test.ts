/**
 * `ClearAnswersModal` against a fake voter context: what it clears, what it says of the pinned questions and the bookmarks, and when it calls `onClear`.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';

const state = $state({ bookmarks: [] as Array<string>, pins: [] as Array<string> });
const resetVoterData = vi.fn();

vi.mock('#lib/contexts/voter/index.ts', () => ({
  getVoterContext: () => ({
    t: (key: string) => key,
    resetVoterData,
    bookmarks: {
      get items() {
        return state.bookmarks;
      }
    },
    pinnedQuestions: {
      get ids() {
        return state.pins;
      }
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key })
}));

const { ClearAnswersModal } = await import('.');

let restoreDialogs: () => void;
let teardown: (() => void) | undefined;

beforeEach(() => {
  restoreDialogs = polyfillDialogs();
  Object.assign(state, { bookmarks: [], pins: [] });
  resetVoterData.mockClear();
});

afterEach(() => {
  teardown?.();
  restoreDialogs();
});

function open(onClear?: () => void): { target: HTMLElement; find: (id: string) => HTMLElement | null } {
  const target = document.body.appendChild(document.createElement('div'));
  const modal = mount(ClearAnswersModal, { target, props: { onClear } });
  teardown = () => {
    void unmount(modal);
    target.remove();
  };
  flushSync();
  modal.openModal();
  flushSync();
  return { target, find: (id) => target.querySelector<HTMLElement>(`[data-testid="${id}"]`) };
}

describe('ClearAnswersModal', () => {
  it.each([false, true])('clears the answers, and the bookmarks when asked to: %s', (alsoBookmarks) => {
    state.bookmarks = ['n1'];
    const { find } = open();
    if (alsoBookmarks) find('clear-bookmarks-option')!.click();
    flushSync();
    find('voter-clear-answers-confirm')!.click();
    expect(resetVoterData).toHaveBeenCalledWith({ keepBookmarks: !alsoBookmarks });
  });

  it('offers to clear the bookmarks only when there are any', () => {
    expect(open().find('clear-bookmarks-option')).toBeNull();
  });

  it('says that the pinned questions are cleared too only when there are any', () => {
    const { find } = open();
    expect(find('voter-clear-answers-pins-too')).toBeNull();
    state.pins = ['q1'];
    flushSync();
    expect(find('voter-clear-answers-pins-too')!.textContent).toBe('results.clearAnswers.pinsToo');
  });

  it('calls `onClear` after the answers are cleared and the dialog has closed', () => {
    const onClear = vi.fn(() => {
      expect(resetVoterData).toHaveBeenCalledOnce();
      expect(document.querySelector('dialog')!.hasAttribute('open')).toBe(false);
    });
    open(onClear).find('voter-clear-answers-confirm')!.click();
    expect(onClear).toHaveReturnedTimes(1);
  });
});
