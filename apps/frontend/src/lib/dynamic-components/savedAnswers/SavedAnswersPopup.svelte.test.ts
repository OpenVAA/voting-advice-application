/**
 * `SavedAnswersPopup` against a fake voter context: what it says, where it leads, and how it closes.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { VoterContext } from '#lib/contexts/voter/index.ts';

const SAVED = { elections: [{ id: 'e1' }], constituencies: [{ id: 'c1', name: 'Uusimaa' }] };

const state = $state({
  numAnswers: 3,
  selected: [] as Array<{ id: string; name: string }>,
  saved: undefined as typeof SAVED | undefined
});
const track = vi.fn();
const onClear = vi.fn();
const onClose = vi.fn();

const voterContext = {
  t: (key: string, params?: object) => (params ? `${key}:${JSON.stringify(params)}` : key),
  track,
  getRoute: { current: (options: object) => JSON.stringify(options) },
  appSettings: { matching: { minimumAnswers: 3 } },
  answers: {
    get answers() {
      return Object.fromEntries(Array.from({ length: state.numAnswers }, (_, i) => [`q${i}`, { value: '1' }]));
    }
  },
  get selectedElections() {
    return state.selected;
  },
  get selectedConstituencies() {
    return state.selected;
  },
  get savedSelection() {
    return state.saved;
  }
} as unknown as VoterContext;

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { SavedAnswersPopup } = await import('.');

let teardown: Array<() => void> = [];

beforeEach(() => {
  Object.assign(state, { numAnswers: 3, selected: [], saved: SAVED });
  vi.clearAllMocks();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(): HTMLElement {
  teardown.push(polyfillDialogs());
  const target = document.body.appendChild(document.createElement('div'));
  const instance = mount(SavedAnswersPopup, { target, props: { voterContext, onClear, onClose } });
  flushSync();
  teardown.push(() => {
    unmount(instance);
    target.remove();
  });
  return target;
}

function find(target: ParentNode, id: string): HTMLElement | null {
  return target.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

function paramsOf(target: ParentNode, id: string): unknown {
  return JSON.parse(find(target, id)!.getAttribute('href')!);
}

describe('SavedAnswersPopup', () => {
  it('opens with an icon, the number of answers and the constituency', async () => {
    const target = render();
    const dialog = find(target, 'saved-answers') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('h2')!.previousElementSibling!.tagName).toBe('svg');
    expect(dialog.textContent).toContain('questions.savedAnswers.content:{"numAnswers":3}');
    expect(find(target, 'saved-answers-constituency')!.textContent).toContain(
      'questions.savedAnswers.constituencies:{"numConstituencies":1,"names":"Uusimaa"}'
    );
    await expectNoAxeViolations(target);
  });

  it('leads to the results and the questions with the saved elections and constituencies', () => {
    const target = render();
    const ids = { electionId: ['e1'], constituencyId: ['c1'] };
    expect(paramsOf(target, 'saved-answers-results')).toEqual({ route: 'Results', ...ids });
    expect(paramsOf(target, 'saved-answers-questions')).toEqual({ route: 'Questions', ...ids });
  });

  it('leaves the choice to the address when it names one', () => {
    state.selected = [{ id: 'x', name: 'Lapland' }];
    const target = render();
    expect(paramsOf(target, 'saved-answers-results')).toEqual({ route: 'Results' });
    expect(find(target, 'saved-answers-constituency')!.textContent).toContain('Lapland');
  });

  it('names every constituency, with their number', () => {
    state.selected = [
      { id: 'x', name: 'Lapland' },
      { id: 'y', name: 'Uusimaa' }
    ];
    expect(find(render(), 'saved-answers-constituency')!.textContent).toContain(
      '{"numConstituencies":2,"names":"Laplandcommon.multipleAnswerSeparatorUusimaa"}'
    );
  });

  it('names no constituency when none is known, and offers no results with too few answers', () => {
    Object.assign(state, { numAnswers: 2, saved: undefined });
    const target = render();
    expect(find(target, 'saved-answers-constituency')).toBeNull();
    expect(find(target, 'saved-answers-results')).toBeNull();
  });

  it('closes before the answers are cleared', () => {
    const target = render();
    onClear.mockImplementation(() => expect(onClose).toHaveBeenCalledOnce());
    find(target, 'saved-answers-clear')!.click();
    expect(track).toHaveBeenCalledWith('returningVoter_chosen', { choice: 'clear' });
    expect(onClear).toHaveBeenCalledOnce();
  });
});
