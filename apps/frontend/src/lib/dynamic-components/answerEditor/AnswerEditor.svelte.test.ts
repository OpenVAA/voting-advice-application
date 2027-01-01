/**
 * `AnswerEditor` with its real questions over a data root, against a fake voter context: the best matches and the number of answers they still need, the unanswered questions alone, the search, clearing the answers, and the grip, which has one question at a time, all of them again, or closes. A message is its key.
 */

import { DataRoot, OBJECT_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { TYPING_ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { endAnimationsAtOnce } from '#lib/dynamic-components/opinionQuestions/endAnimations.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import type { Id } from '@openvaa/core';
import type { DrawerShape } from '#lib/components/modal/drawerHost/index.ts';

const root = new DataRoot();
root.provideQuestionData({
  categories: [{ id: 'economy', name: 'Economy', type: 'opinion', order: 1 }],
  questions: ['one', 'two', 'three'].map((id, i) => ({
    id,
    name: `Question ${id}`,
    type: QUESTION_TYPE.SingleChoiceOrdinal,
    categoryId: 'economy',
    choices: ['No', 'Maybe', 'Yes'].map((label, j) => ({ id: `${j}`, label, normalizableValue: j })),
    order: i
  }))
});
const QUESTIONS = ['one', 'two', 'three'].map((id) => root.getQuestion(id));

/** Seven candidates, the seventh the best. */
const MATCHES = Array.from(
  { length: 7 },
  (_, i) =>
    new Match({
      distance: (7 - i) / 10,
      target: {
        id: `nomination-${i}`,
        objectType: OBJECT_TYPE.CandidateNomination,
        electionSymbol: '',
        parentNomination: { entity: { shortName: `P${i}` } },
        entity: {
          id: `candidate-${i}`,
          name: `Candidate ${i}`,
          shortName: '',
          type: 'candidate',
          color: null,
          image: null
        }
      } as never
    }) as unknown as MaybeWrappedEntityVariant
);

const answers = $state<Record<Id, { value: unknown }>>({});
const settings = $state({ previewWhileEditing: true });
const track = vi.fn();

const base = {
  locale: 'en',
  locales: ['en'],
  darkMode: false,
  t: (key: string, params?: object) => (params ? `${key} ${Object.values(params).join('/')}` : key),
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  track
};

const context = {
  ...base,
  appSettings: {
    matching: { minimumAnswers: 2 },
    questions: { showCategoryTags: true, interactiveInfo: { enabled: false } }
  },
  answers: {
    answers,
    setAnswer: (id: Id, value: unknown) => void (answers[id] = { value }),
    deleteAnswer: (id: Id) => void delete answers[id]
  },
  questionWeights: { enabled: false, options: [], getWeight: () => 1 },
  pinnedQuestions: { enabled: false, ids: [], isPinned: () => false },
  bookmarks: { items: [] },
  resetVoterData: () => {
    for (const id of Object.keys(answers)) delete answers[id];
  },
  voterTools: {
    get previewWhileEditing() {
      return settings.previewWhileEditing;
    }
  },
  getOpinionQuestions: () => QUESTIONS,
  getMatchAnswerCount: () => Object.keys(answers).length,
  getMatches: () => MATCHES
};

vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => base }));
const openEntityDrawer = vi.fn();
vi.mock('#lib/dynamic-components/entityDetails/index.ts', () => ({
  openEntityDrawer: (...args: Array<unknown>) => openEntityDrawer(...args)
}));

installResizeObserver();
polyfillDialogs();
stubMatchMedia();
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.setPointerCapture = () => undefined;

const { default: AnswerEditor } = await import('./AnswerEditor.svelte');

let teardown: (() => void) | undefined;
afterEach(() => {
  teardown?.();
  teardown = undefined;
  vi.useRealTimers();
  for (const id of Object.keys(answers)) delete answers[id];
  settings.previewWhileEditing = true;
  track.mockClear();
});

function render(initial: Array<Id> = []) {
  for (const id of initial) answers[id] = { value: '0' };
  let shape = $state.raw<DrawerShape>({});
  const onClose = vi.fn();
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(AnswerEditor, {
    target,
    props: {
      electionId: 'e1',
      entityType: 'candidate',
      get shape() {
        return shape;
      },
      onShape: (next) => (shape = next),
      onClose
    }
  });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };

  function find(id: string): HTMLElement | null {
    return target.querySelector<HTMLElement>(`[data-testid="answer-editor${id && `-${id}`}"]`);
  }
  async function press(id: string): Promise<void> {
    find(id)!.click();
    flushSync();
    await tick();
  }
  async function drag(by: number): Promise<void> {
    for (const [type, clientY] of [
      ['pointerdown', 0],
      ['pointermove', by],
      ['pointerup', by]
    ] as const)
      find('grip')!.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true }));
    // A browser ends the drag with a click.
    find('grip')?.click();
    flushSync();
    await tick();
  }
  return {
    target,
    find,
    press,
    drag,
    onClose,
    shape: () => shape,
    listed: () => [...target.querySelectorAll<HTMLElement>('[data-question]')].map((e) => e.dataset.question)
  };
}

describe('the best matches', () => {
  it('ask for as many answers as are missing, and then are the five best with their parties', () => {
    const { find } = render(['one']);
    expect(find('answer-more')!.textContent).toContain('questions.resultsPreview.answerMore 1');
    expect(find('top-matches')).toBeNull();

    answers.two = { value: '1' };
    flushSync();
    expect(find('answer-more')).toBeNull();
    const items = [...find('top-matches')!.querySelectorAll('li')];
    expect(items).toHaveLength(5);
    expect(items[0].textContent).toContain('P6');
  });

  it('are left out with the setting off', () => {
    settings.previewWhileEditing = false;
    const { find } = render(['one', 'two']);
    expect(find('top-matches')).toBeNull();
    expect(find('answer-more')).toBeNull();
  });

  it('open the entity over the answers', () => {
    const { find } = render(['one', 'two']);
    expect(openEntityDrawer).toHaveBeenLastCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ over: true, closeOnNavigation: true })
    );
    find('top-matches')!.querySelector('button')!.click();
    expect(track).toHaveBeenCalledWith('results_ranked_entity', { entityType: 'candidate', score: 90 });
  });
});

describe('the unanswered questions', () => {
  it('stay while they are answered', async () => {
    const { find, press, listed } = render(['one']);
    expect(find('progress')!.textContent).toContain('1/3');
    await press('unanswered');
    expect(listed()).toEqual(['two', 'three']);
    answers.two = { value: '1' };
    flushSync();
    expect(listed()).toEqual(['two', 'three']);
    expect(find('progress')!.textContent).toContain('2/3');
    await press('unanswered');
    expect(listed()).toEqual(['one', 'two', 'three']);
  });

  it('cannot be asked for when there are none, but can be let go of once the last is answered', async () => {
    const { find, press, listed } = render(['one', 'two']);
    const checkbox = find('unanswered') as HTMLInputElement;
    await press('unanswered');
    answers.three = { value: '1' };
    flushSync();
    expect(listed()).toEqual(['three']);
    expect(checkbox.disabled).toBe(false);
    await press('unanswered');
    expect(listed()).toEqual(['one', 'two', 'three']);
    expect(checkbox.disabled).toBe(true);
  });
});

describe('an answer the question does not accept', () => {
  it('is not counted, and is listed among the unanswered', async () => {
    answers.one = { value: 'removed' };
    const { find, press, listed } = render(['two']);
    expect(find('progress')!.textContent).toContain('1/3');
    await press('unanswered');
    expect(listed()).toEqual(['one', 'three']);
  });
});

describe('the search', () => {
  it('narrows the questions by their text', () => {
    const { target, find, listed } = render();
    const input = target.querySelector<HTMLInputElement>('input[type="text"], input[type="search"]')!;
    function search(text: string): void {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
    }
    search('TWO');
    expect(listed()).toEqual(['two']);
    expect(find('status')!.textContent).toBe('entityList.controls.showingNumResults 1');
    vi.useFakeTimers();
    search('nothing like it');
    expect(listed()).toEqual([]);
    expect(find('status')!.textContent).toBe('entityList.controls.noSearchResults');
    vi.advanceTimersByTime(TYPING_ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(target.querySelector('[data-testid="text-filter-status"]')!.textContent!.trim()).toBe(
      'entityList.controls.noSearchResults'
    );
    search('');
    expect(listed()).toHaveLength(3);
    expect(find('status')).toBeNull();
  });

  it('tells how many it finds beside all of them, not beside one at a time', async () => {
    const { target, find, press, listed } = render();
    const input = target.querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = 'two';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(find('status')).not.toBeNull();
    await press('grip');
    expect(listed()).toEqual(['two']);
    expect(find('status')).toBeNull();
  });

  it('lists what it finds in a folded category, which is folded again after it', async () => {
    onTestFinished(endAnimationsAtOnce());
    const { target, listed } = render();
    function category(): HTMLElement | null {
      return target.querySelector<HTMLElement>('[data-testid="opinion-question-category"]');
    }
    const input = target.querySelector<HTMLInputElement>('input[type="text"]')!;
    async function search(text: string): Promise<void> {
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
      await tick();
    }
    category()!.click();
    flushSync();
    await vi.waitFor(() => expect(listed()).toEqual([]));
    await search('two');
    expect(listed()).toEqual(['two']);
    expect(category()).toBeNull();
    await search('');
    expect(category()!.getAttribute('aria-expanded')).toBe('false');
    expect(listed()).toEqual([]);
  });
});

describe('the button that clears the answers', () => {
  it('asks first', async () => {
    const { target, press } = render(['one', 'two']);
    await press('clear');
    expect(Object.keys(answers)).toHaveLength(2);
    target.querySelector<HTMLElement>('[data-testid="voter-clear-answers-confirm"]')!.click();
    expect(Object.keys(answers)).toHaveLength(0);
  });
});

describe('the grip', () => {
  it('has one question at a time, and all of them again', async () => {
    const { find, press, listed, shape } = render();
    await press('grip');
    expect(shape().size).toBe('content');
    expect(listed()).toHaveLength(1);
    expect(find('top-matches') ?? find('answer-more')).toBeNull();
    const [first] = listed();
    await press(first === 'three' ? 'previous' : 'next');
    expect(listed()).toHaveLength(1);
    expect(listed()[0]).not.toBe(first);
    await press('grip');
    expect(shape().size).toBeUndefined();
    expect(listed()).toHaveLength(3);
  });

  it('leaves the focus on the other button when the first or the last question is reached', async () => {
    const { find, press, listed } = render();
    await press('grip');
    while (listed()[0] !== 'one') await press('previous');
    find('next')!.focus();
    await press('next');
    expect(document.activeElement).toBe(find('next'));
    await press('next');
    expect(listed()).toEqual(['three']);
    expect(document.activeElement).toBe(find('previous'));
    await press('previous');
    await press('previous');
    expect(document.activeElement).toBe(find('next'));
  });

  it('is dragged down to one question and then shut, and up to all of them', async () => {
    const { drag, shape, onClose } = render();
    await drag(30);
    expect(shape()).toEqual({ offset: 0 });
    await drag(100);
    expect(shape()).toEqual({ size: 'content' });
    await drag(-60);
    expect(shape()).toEqual({});
    await drag(100);
    await drag(100);
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('accessibility', () => {
  it('has no WCAG 2.1 A or AA violation, with all questions or one', async () => {
    const { target, press } = render(['one', 'two']);
    await expectNoAxeViolations(target);
    await press('grip');
    await expectNoAxeViolations(target);
  });
});
