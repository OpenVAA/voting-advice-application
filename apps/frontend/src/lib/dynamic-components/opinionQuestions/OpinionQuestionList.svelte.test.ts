/**
 * `OpinionQuestionList` with its real questions and inputs over a data root, and reactive stand-ins for the voter's answers, weights and pins. A message is its key, followed by its parameters.
 */

import { getQuestionWeightOptions } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { OpinionQuestionListProps } from './OpinionQuestionList.type';

const { message } = vi.hoisted(() => ({
  message: (key: string, params: object = {}) => [key, ...Object.values(params)].join('|')
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    locale: 'en',
    t: message,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    track: () => undefined,
    appSettings: { questions: { interactiveInfo: { enabled: true } } }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: message,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

installResizeObserver();

const { default: OpinionQuestionList } = await import('./OpinionQuestionList.svelte');

const SCALE = ['Disagree', 'Neutral', 'Agree'].map((label, i) => ({ id: `${i}`, label, normalizableValue: i }));
const OPTIONS = ['a', 'b', 'c'].map((id) => ({ id, label: id.toUpperCase() }));

const root = new DataRoot();
root.provideQuestionData({
  categories: [
    { id: 'economy', name: 'Economy', type: 'opinion', order: 1 },
    { id: 'schools', name: 'Schools', type: 'opinion', order: 2 }
  ],
  questions: [
    {
      id: 'many',
      name: 'Pick two',
      type: QUESTION_TYPE.MultipleChoiceCategorical,
      categoryId: 'economy',
      choices: OPTIONS,
      minSelections: 2,
      order: 1
    },
    {
      id: 'tax',
      name: 'Lower taxes?',
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      categoryId: 'economy',
      choices: SCALE,
      info: 'About taxes',
      order: 2
    },
    {
      id: 'rank',
      name: 'Rank these',
      type: QUESTION_TYPE.PreferenceOrder,
      categoryId: 'schools',
      choices: OPTIONS,
      order: 3
    },
    {
      id: 'pay',
      name: 'Free lunches?',
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      categoryId: 'schools',
      choices: SCALE,
      order: 4
    }
  ]
});
root.provideEntityData([
  {
    type: 'candidate',
    id: 'ada',
    firstName: 'Ada',
    lastName: 'Alpha',
    answers: { tax: { value: '2', info: 'Because' }, many: { value: ['a', 'b'] } }
  },
  {
    type: 'candidate',
    id: 'bo',
    firstName: 'Bo',
    lastName: 'Beta',
    answers: { tax: { value: '0', info: 'Well' }, rank: { value: ['b', 'a', 'c'] } }
  },
  {
    type: 'candidate',
    id: 'cy',
    firstName: 'Cy',
    lastName: 'Gamma',
    answers: { tax: { value: '0' }, rank: { value: ['b', 'c', 'a'] } }
  }
]);
const QUESTIONS = ['many', 'tax', 'rank', 'pay'].map((id) => root.getQuestion(id));
const ADA = root.getEntity('candidate', 'ada');
const ALL = ['ada', 'bo', 'cy'].map((id) => root.getEntity('candidate', id));

let teardown: Array<() => void> = [];
afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the list with the voter's answers and pins. */
function render({
  answers: initial = {},
  pins: initialPins = [],
  pinning = false,
  weightOptions = getQuestionWeightOptions('half-normal-double'),
  ...props
}: Partial<Omit<OpinionQuestionListProps, 'answers'>> & {
  answers?: Record<Id, { value: unknown }>;
  pins?: Array<Id>;
  pinning?: boolean;
  weightOptions?: ReadonlyArray<QuestionWeightOption>;
} = {}) {
  const answers = $state<Record<Id, { value: unknown }>>({ ...initial });
  const weights = $state<Record<Id, number>>({});
  let pins = $state([...initialPins]);
  const state = {
    answers: {
      answers,
      setAnswer: vi.fn((id: Id, value: unknown) => void (answers[id] = { value })),
      deleteAnswer: vi.fn((id: Id) => void delete answers[id]),
      reset: () => undefined
    },
    questionWeights: {
      enabled: true,
      options: weightOptions,
      weights,
      getWeight: (id: Id) => weights[id] ?? 1,
      setWeight: (id: Id, weight: number) => void (weights[id] = weight),
      resetWeight: () => undefined
    },
    pinnedQuestions: {
      enabled: pinning,
      get ids() {
        return pins;
      },
      isPinned: (id: Id) => pins.includes(id),
      toggle: (id: Id) => void (pins = pins.includes(id) ? pins.filter((pin) => pin !== id) : [...pins, id])
    }
  };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(OpinionQuestionList, {
    target,
    props: { questions: QUESTIONS, ...state, ...props } as never
  });
  flushSync();
  teardown.push(() => {
    void unmount(component);
    target.remove();
  });

  function question(id: Id): HTMLElement {
    return target.querySelector<HTMLElement>(`[data-question="${id}"]`)!;
  }
  function find(id: Id, testId: string): HTMLElement | null {
    return question(id).querySelector<HTMLElement>(`[data-testid="opinion-question-${testId}"]`);
  }
  async function press(id: Id, testId: string): Promise<void> {
    find(id, testId)!.click();
    flushSync();
    await tick();
  }
  async function pick(id: Id, index: number): Promise<void> {
    question(id).querySelectorAll<HTMLInputElement>('input')[index].click();
    flushSync();
    // The answer is set after the next paint.
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    flushSync();
  }
  return { target, state, question, find, press, pick };
}

/** jsdom has no animations, so a fold is over as it starts. */
function endAnimationsAtOnce(): void {
  Element.prototype.animate = () =>
    ({
      cancel: () => undefined,
      set onfinish(end: () => void) {
        end();
      }
    }) as never;
  teardown.push(() => delete (Element.prototype as Partial<Element>).animate);
}

function isOpen(element: HTMLElement): boolean {
  return element.querySelector('[data-open]') !== null;
}

describe('editing in the default variant', () => {
  it('opens on a press of the answers, one question at a time, and closes on Done alone', async () => {
    const { question, press, pick, state, find } = render({ editable: true, answers: { tax: { value: '0' } } });
    expect(find('tax', 'edit')!.getAttribute('aria-label')).toBe(
      'common.labelAndValue|questions.editing.edit|Lower taxes?'
    );
    expect(find('pay', 'edit')!.getAttribute('aria-label')).toBe(
      'common.labelAndValue|questions.editing.answer|Free lunches?'
    );

    await press('tax', 'edit');
    expect(isOpen(question('tax'))).toBe(true);
    expect((document.activeElement as HTMLInputElement).checked).toBe(true);
    await pick('tax', 2);
    expect(state.answers.setAnswer).toHaveBeenCalledWith('tax', '2');
    expect(isOpen(question('tax'))).toBe(true);

    await press('pay', 'edit');
    expect(isOpen(question('tax'))).toBe(false);
    expect(isOpen(question('pay'))).toBe(true);

    await press('pay', 'done');
    expect(isOpen(question('pay'))).toBe(false);
    expect(document.activeElement).toBe(find('pay', 'edit'));
  });

  it('shows the importance of an answered question while it is open, and one that is not the default after', async () => {
    const { question, press, state, find } = render({ editable: true, answers: { tax: { value: '0' } } });
    await press('pay', 'edit');
    expect(question('pay').querySelector('[data-testid="question-weight-option"]')).toBeNull();
    await press('tax', 'edit');
    const options = question('tax').querySelectorAll<HTMLInputElement>('[data-testid="question-weight-option"]');
    options[2].click();
    flushSync();
    expect(state.questionWeights.getWeight('tax')).toBe(2);
    expect(find('tax', 'weight')).toBeNull();
    await press('tax', 'done');
    expect(find('tax', 'weight')).not.toBeNull();
  });

  it('never stores an unfinished answer, and deletes the one it replaces', async () => {
    const { question, press, pick, state, find } = render({ editable: true });
    await press('many', 'edit');
    expect(find('many', 'delete')!.hasAttribute('disabled')).toBe(true);
    await pick('many', 0);
    expect(state.answers.setAnswer).not.toHaveBeenCalled();
    expect(find('many', 'delete')!.hasAttribute('disabled')).toBe(false);
    await pick('many', 1);
    expect(state.answers.setAnswer).toHaveBeenCalledWith('many', ['a', 'b']);
    await pick('many', 0);
    expect(state.answers.deleteAnswer).toHaveBeenCalledWith('many');
    expect(question('many').querySelectorAll('[data-answer] input:checked')).toHaveLength(1);

    await press('many', 'done');
    await press('many', 'edit');
    expect(question('many').querySelectorAll('[data-answer] input:checked')).toHaveLength(0);
  });

  it('clears the input when the answer is deleted', async () => {
    const { question, press, state, find } = render({ editable: true, answers: { many: { value: ['a', 'b'] } } });
    await press('many', 'edit');
    expect(question('many').querySelectorAll('[data-answer] input:checked')).toHaveLength(2);
    await press('many', 'delete');
    expect(state.answers.deleteAnswer).toHaveBeenCalledWith('many');
    expect(question('many').querySelectorAll('[data-answer] input:checked')).toHaveLength(0);
    expect(find('many', 'delete')!.hasAttribute('disabled')).toBe(true);
  });

  it.each(['default', 'compact'] as const)(
    'moves the focus to the input when the answer is deleted in the %s variant',
    async (variant) => {
      const { question, press, find } = render({ editable: true, variant, answers: { tax: { value: '2' } } });
      if (variant === 'default') await press('tax', 'edit');
      find('tax', 'delete')!.focus();
      await press('tax', 'delete');
      await tick();
      expect(document.activeElement).toBe(question('tax').querySelector('[data-answer] input'));
    }
  );

  it('clears the input when the answer is deleted elsewhere', async () => {
    const { question, state } = render({
      editable: true,
      variant: 'compact',
      answers: { many: { value: ['a', 'b'] } }
    });
    state.answers.deleteAnswer('many');
    flushSync();
    expect(question('many').querySelectorAll('[data-answer] input:checked')).toHaveLength(0);
  });

  it('takes over an answer changed elsewhere, so that the next pick builds on it', async () => {
    const { question, pick, state } = render({
      editable: true,
      variant: 'compact',
      answers: { many: { value: ['a', 'b'] } }
    });
    state.answers.setAnswer('many', ['a', 'c']);
    flushSync();
    const checked = [...question('many').querySelectorAll<HTMLInputElement>('[data-answer] input')].map(
      (input) => input.checked
    );
    expect(checked).toEqual([true, false, true]);
    await pick('many', 1);
    expect(state.answers.setAnswer).toHaveBeenLastCalledWith('many', ['a', 'c', 'b']);
  });

  it('shows no delete button for an unfinished answer that one given and deleted elsewhere replaced', async () => {
    const { pick, state, find } = render({ editable: true, variant: 'compact' });
    await pick('many', 0);
    expect(find('many', 'delete')).not.toBeNull();
    state.answers.setAnswer('many', ['b', 'c']);
    flushSync();
    state.answers.deleteAnswer('many');
    flushSync();
    expect(find('many', 'delete')).toBeNull();
  });

  it('leaves the input mounted while the user answers in it, and when another question is answered', async () => {
    const { question, pick, state } = render({ editable: true, variant: 'compact' });
    const input = question('many').querySelector('[data-answer] input');
    await pick('many', 0);
    await pick('many', 1);
    await pick('many', 0);
    state.answers.setAnswer('tax', '1');
    flushSync();
    expect(question('many').querySelector('[data-answer] input')).toBe(input);
  });

  it('sets an answer that waits for the paint before the list goes', async () => {
    const { question, state, press } = render({ editable: true });
    await press('tax', 'edit');
    question('tax').querySelectorAll<HTMLInputElement>('input')[1].click();
    expect(state.answers.setAnswer).not.toHaveBeenCalled();
    teardown.pop()!();
    expect(state.answers.setAnswer).toHaveBeenCalledWith('tax', '1');
  });

  it('offers reading more where there is something to read', async () => {
    const open = vi.spyOn(drawerHost, 'open').mockImplementation(() => undefined);
    const { press, find } = render({ editable: true });
    await press('pay', 'edit');
    expect(find('pay', 'info')).toBeNull();
    await press('tax', 'edit');
    await press('tax', 'info');
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ over: true }));
    open.mockRestore();
  });
});

describe('the compact variant', () => {
  it.each([
    ['the weight it shows', undefined, 'questions.weights.label|1'],
    ["that weight and the option's own label", 'Normal', 'questions.weights.label|1 (Normal)']
  ])('names the importance button with %s', (_case, label, weight) => {
    const { find } = render({
      editable: true,
      variant: 'compact',
      answers: { tax: { value: '0' } },
      weightOptions: [{ weight: 1, ...(label ? { label: label as never } : {}) }, { weight: 2 }]
    });
    const button = find('tax', 'weight-step')!;
    expect(button.textContent).toBe('questions.weights.label|1');
    expect(button.getAttribute('aria-label')).toBe(
      `common.labelAndValue|questions.weights.yourWeight|${weight}|Lower taxes?`
    );
  });

  it('is open for editing without the buttons of the default one, and steps the importance', async () => {
    const { question, pick, press, state, find } = render({ editable: true, variant: 'compact' });
    expect(find('tax', 'edit')).toBeNull();
    expect(find('tax', 'delete')).toBeNull();
    await pick('tax', 1);
    expect(state.answers.setAnswer).toHaveBeenCalledWith('tax', '1');
    await press('tax', 'weight-step');
    expect(state.questionWeights.getWeight('tax')).toBe(2);
    await press('tax', 'weight-step');
    expect(state.questionWeights.getWeight('tax')).toBe(0.5);
    await press('tax', 'delete');
    expect(state.questionWeights.getWeight('tax')).toBe(1);
    expect(question('tax').querySelectorAll('[data-answer] input:checked')).toHaveLength(0);
  });
});

describe('without editing and pinning', () => {
  it('has no button but the folding ones', () => {
    const { target } = render({ entities: [ADA], categories: 'headings', answers: { tax: { value: '0' } } });
    const buttons = [...target.querySelectorAll('button')];
    expect(buttons.map((button) => button.dataset.testid)).toEqual([
      'opinion-question-category',
      'opinion-question-category'
    ]);
  });

  it('shows the open answer of the one entity, and who has not answered', () => {
    const { find } = render({ entities: [ADA], answers: { tax: { value: '0' }, pay: { value: '0' } } });
    expect(find('tax', 'open-answer')!.textContent).toContain('Because');
    expect(find('tax', 'missing-notice')).toBeNull();
    expect(find('many', 'missing-notice')!.textContent).toBe('questions.answers.youHaventAnswered');
    expect(find('rank', 'missing-notice')!.textContent).toBe('questions.answers.bothHaventAnswered|AA');
    expect(find('pay', 'missing-notice')!.textContent).toBe('questions.answers.entityHasntAnswered|AA');
  });
});

describe('several entities', () => {
  it('shows their comments behind a button, and marks who has one', async () => {
    const { find, press, question } = render({ entities: ALL, answers: { tax: { value: '0' } } });
    expect(find('tax', 'open-answer')).toBeNull();
    expect(question('tax').querySelectorAll('[data-answer] [data-testid="answer-marker-comment"]')).toHaveLength(2);
    const toggle = find('tax', 'comments-toggle')!;
    endAnimationsAtOnce();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe(
      'common.labelAndValue|questions.answers.showComments|2|Lower taxes?'
    );
    await press('tax', 'comments-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const comments = [...question('tax').querySelectorAll('[data-testid="opinion-question-comment"]')];
    expect(comments.map((comment) => comment.querySelector('.sr-only')?.textContent)).toEqual(['Ada Alpha', 'Bo Beta']);
    expect(find('rank', 'comments-toggle')).toBeNull();
  });

  it('names those without an answer', () => {
    const { find } = render({ entities: ALL });
    expect(find('tax', 'no-answer')).toBeNull();
    expect(find('rank', 'no-answer')!.querySelector('.sr-only')!.textContent).toBe('Ada Alpha');
    expect(find('pay', 'no-answer')!.querySelectorAll('.sr-only')).toHaveLength(3);
  });

  it('opens a question on a press of the answers around the edit button too', () => {
    const { question } = render({ entities: ALL, editable: true });
    question('rank').querySelector<HTMLElement>('[data-testid="ranking-compare"]')!.click();
    flushSync();
    expect(isOpen(question('rank'))).toBe(true);
  });

  it('hides their answers and comments while the question is open', async () => {
    const { find, press, question } = render({ entities: ALL, editable: true });
    expect(question('rank').querySelectorAll('[data-testid="ranking-compare"] thead th')).toHaveLength(3);
    await press('rank', 'edit');
    expect(question('rank').querySelector('[data-testid="ranking-compare"]')).toBeNull();
    expect(find('rank', 'no-answer')).toBeNull();
    expect(question('rank').querySelectorAll('[data-answer] button').length).toBeGreaterThan(0);
    await press('tax', 'edit');
    expect(find('tax', 'comments-toggle')).toBeNull();
    expect(question('tax').querySelector('[data-testid="entity-selected-answer"]')).toBeNull();
    await press('tax', 'done');
    expect(find('tax', 'comments-toggle')).not.toBeNull();
    expect(question('tax').querySelector('[data-testid="entity-selected-answer"]')).not.toBeNull();
  });
});

describe('order', () => {
  function shape(target: HTMLElement): Array<string | undefined> {
    return [...target.querySelectorAll<HTMLElement>('[data-testid="opinion-question-category"], [data-question]')].map(
      (element) => element.dataset.question ?? element.textContent?.trim()
    );
  }

  it('has the pinned questions before the first category, and keeps the focus on the pin', async () => {
    const { target, press, find } = render({ categories: 'headings', pinning: true, pins: ['pay'] });
    expect(shape(target)).toEqual(['pay', 'Economy', 'many', 'tax', 'Schools', 'rank']);
    await press('tax', 'pin');
    expect(shape(target)).toEqual(['tax', 'pay', 'Economy', 'many', 'Schools', 'rank']);
    expect(find('tax', 'pin')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(find('tax', 'pin'));
  });

  it('has the tags of their categories on the pinned questions alone', () => {
    const { target, question } = render({ categories: 'headings', pinning: true, pins: ['pay'] });
    expect(target.querySelectorAll('[data-testid="category-tag"]')).toHaveLength(1);
    expect(question('pay').querySelector('[data-testid="category-tag"]')!.textContent).toContain('Schools');
  });

  it('has a tag on every question and no headings of categories when asked for tags', () => {
    const { target } = render({ categories: 'tags', pinning: true, pins: ['pay'] });
    expect(shape(target)).toEqual(['pay', 'many', 'tax', 'rank']);
    expect(target.querySelectorAll('[data-testid="category-tag"]')).toHaveLength(4);
  });

  it("has the questions' headings one level below what they stand under", () => {
    const { question } = render({ categories: 'headings', pinning: true, pins: ['pay'] });
    expect(question('pay').querySelector('h3')!.textContent).toContain('Free lunches?');
    expect(question('tax').querySelector('h4')!.textContent).toContain('Lower taxes?');
  });

  it("has the questions' headings right below the section's without categories", () => {
    expect(render().target.querySelectorAll('[data-question] h3')).toHaveLength(4);
  });

  it('has no categories unless asked for', () => {
    const { target } = render({ pinning: true, pins: ['many'] });
    expect(shape(target)).toEqual(['many', 'tax', 'rank', 'pay']);
    expect(target.querySelector('[data-testid="category-tag"]')).toBeNull();
  });

  it('shows the shared names once, by the first question in view that uses them', async () => {
    const { target, question } = render({ categories: 'headings' });
    const NAMES = '[data-testid="opinion-question-shared-names"]';
    expect(target.querySelectorAll(NAMES)).toHaveLength(1);
    expect(question('tax').querySelector(NAMES)!.textContent).toBe('DisagreeNeutralAgree');
    endAnimationsAtOnce();
    target.querySelector<HTMLElement>('[data-testid="opinion-question-category"]')!.click();
    flushSync();
    expect(question('pay').querySelector(NAMES)).not.toBeNull();
  });
});

describe('accessibility', () => {
  it.each(['default', 'compact'] as const)('has no WCAG 2.1 A or AA violation in the %s variant', async (variant) => {
    const { target, press } = render({
      variant,
      editable: true,
      pinning: true,
      categories: 'headings',
      entities: variant === 'default' ? [ADA] : [],
      answers: { tax: { value: '0' }, many: { value: ['a', 'b'] } }
    });
    if (variant === 'default') await press('tax', 'edit');
    await expectNoAxeViolations(target);
  });

  it('has none with several entities and their comments open', async () => {
    const { target, press } = render({ editable: true, entities: ALL, answers: { tax: { value: '0' } } });
    endAnimationsAtOnce();
    await press('tax', 'comments-toggle');
    await expectNoAxeViolations(target);
  });
});
