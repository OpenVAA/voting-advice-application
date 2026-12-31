/**
 * `OpinionQuestionInput` with a ranking question and with a multiple-choice question.
 *
 * A ranking is not a set of checkbox selections: the ranking branch renders the ranking input with the question's choices and effective bounds, keeps the in-progress ranking per question across an answer the parent clears, and sets the bound `valid` from the class's `isAnswered` before every `onChange`, which the voter layout reads in the same call stack. Its `focus` moves to the ranking input. In display mode the two rankings are compared side by side, or the one there is shown, headed by whose it is in a comparison.
 *
 * A ranking question's range labels, from its custom data, reach the ranking views in both modes.
 *
 * A multiple-choice question sets the bound `valid` from the class's `isAnswered` too.
 *
 * The filling instructions are shown in answer mode for every supported type and describe the group or the slider.
 *
 * A single-choice or boolean question forwards `onConfirm` after `onChange` on a pointer selection or Enter.
 */

import {
  BooleanQuestion,
  DataRoot,
  MultipleChoiceCategoricalQuestion,
  NumberQuestion,
  PreferenceOrderQuestion,
  QUESTION_TYPE,
  SingleChoiceOrdinalQuestion,
  TextQuestion
} from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import BoundValidHarness from './__tests__/BoundValidHarness.svelte';
import { entityStub } from './__tests__/entityStub';
import {
  displayLabels,
  poolButton,
  poolButtons,
  press,
  rankedLabels
} from '../ranking/__tests__/rankingTestHarness.svelte';
import type { Answer, AnyQuestionVariant } from '@openvaa/data';
import type { OpinionQuestionInputProps } from './OpinionQuestionInput.type';

installResizeObserver();

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const OpinionQuestionInput = (await import('./OpinionQuestionInput.svelte')).default;

const CHOICES = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' }
];

const root = new DataRoot();

function rankingQuestion(
  id = 'question-ranking',
  bounds: { minSelections?: number; maxSelections?: number } = {}
): PreferenceOrderQuestion {
  return new PreferenceOrderQuestion({
    data: { id, type: QUESTION_TYPE.PreferenceOrder, name: 'Ranking', categoryId: 'X', choices: CHOICES, ...bounds },
    root
  });
}

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function mountTarget(): HTMLElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  return target;
}

type Harness = {
  records: Array<{ value: unknown; valid: boolean }>;
  setQuestion: (question: AnyQuestionVariant) => void;
  setAnswer: (answer: Answer | null | undefined) => void;
};

function mountHarness(initial: {
  question: AnyQuestionVariant;
  answer?: Answer | null;
  mode?: 'answer' | 'display';
  warnUnmetConstraint?: boolean;
}): Harness {
  const records: Harness['records'] = [];
  const harness = { records } as Harness;
  component = mount(BoundValidHarness, {
    target: mountTarget(),
    props: {
      initial,
      onRecord: (record) => records.push(record),
      onReady: ({ setQuestion, setAnswer }) => {
        harness.setQuestion = (q) => {
          setQuestion(q);
          flushSync();
        };
        harness.setAnswer = (a) => {
          setAnswer(a);
          flushSync();
        };
      }
    }
  });
  flushSync();
  return harness;
}

/** Mount a ranking question in display mode with the given answers. */
function mountDisplay(props: Pick<OpinionQuestionInputProps, 'answer' | 'compare'>): void {
  component = mount(OpinionQuestionInput, {
    target: mountTarget(),
    props: { question: rankingQuestion(), mode: 'display', ...props }
  });
  flushSync();
}

afterEach(() => {
  vi.useRealTimers();
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('OpinionQuestionInput with a ranking question', () => {
  it('renders the ranking input in answer mode, with no checkbox and no unsupported-question message', () => {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: { question: rankingQuestion(), mode: 'answer' }
    });
    flushSync();
    expect(poolButtons(target)).toHaveLength(3);
    expect(target.querySelector('input[type="checkbox"]')).toBeNull();
    expect(target.textContent).not.toContain('error.unsupportedQuestion');
  });

  it('bubbles every change with the bound valid already set: false until every choice is ranked', async () => {
    const question = rankingQuestion();
    const h = mountHarness({ question });

    await press(poolButton(target, 'B'));
    await press(poolButton(target, 'C'));
    await press(poolButton(target, 'A'));

    expect(h.records).toEqual([
      { value: ['b'], valid: false },
      { value: ['b', 'c'], valid: false },
      { value: ['b', 'c', 'a'], valid: true }
    ]);
  });

  it('is valid after one choice when the question asks for one or two', async () => {
    const h = mountHarness({ question: rankingQuestion('question-top', { minSelections: 1, maxSelections: 2 }) });

    await press(poolButton(target, 'A'));

    expect(h.records).toEqual([{ value: ['a'], valid: true }]);
  });

  it('seeds the ranking from the answer, without a choice the question does not have', () => {
    mountHarness({ question: rankingQuestion(), answer: { value: ['c', 'x', 'a'] } });
    expect(rankedLabels(target)).toEqual(['C', 'A']);
  });

  it('reseeds from the answer when the question changes', () => {
    const h = mountHarness({ question: rankingQuestion(), answer: { value: ['c'] } });
    expect(rankedLabels(target)).toEqual(['C']);

    h.setAnswer({ value: ['b', 'a'] });
    h.setQuestion(rankingQuestion('question-other'));

    expect(rankedLabels(target)).toEqual(['B', 'A']);
  });

  it('drops an announcement still waiting when the question changes to another ranking question', async () => {
    const h = mountHarness({ question: rankingQuestion() });

    vi.useFakeTimers();
    await press(poolButton(target, 'B'));
    h.setQuestion(rankingQuestion('question-next'));
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();

    expect(target.querySelector('[data-testid="ranking-status"]')?.textContent?.trim()).toBe('');
  });

  it('keeps the in-progress ranking when the parent clears an incomplete answer', async () => {
    const h = mountHarness({ question: rankingQuestion() });

    await press(poolButton(target, 'B'));
    h.setAnswer(null);

    expect(rankedLabels(target)).toEqual(['B']);
  });

  it('shows the answer locked in display mode: the ranked rows, then the line of the unranked ones', () => {
    mountHarness({
      question: rankingQuestion(),
      answer: { value: ['b'] },
      mode: 'display'
    });
    expect(displayLabels(target)).toEqual(['B']);
    expect(target.querySelector('[data-testid="ranking-display"] li')?.textContent).toContain('1');
    expect(target.querySelector('[data-testid="ranking-display-unranked"]')).not.toBeNull();
    expect(target.querySelector('[data-ranked-item]')).toBeNull();
    expect(target.querySelector('button')).toBeNull();
  });

  it('shows no heading over the one ranking outside a comparison', () => {
    mountHarness({ question: rankingQuestion(), answer: { value: ['b'] }, mode: 'display' });
    expect(target.querySelector('[data-testid="opinion-ranking-heading"]')).toBeNull();
  });

  it('shows the other ranking beside the answer in display mode when both are there', () => {
    mountDisplay({
      answer: { value: ['b'] },
      compare: [{ entity: entityStub('Other'), answer: { value: ['c', 'a'] } }]
    });
    const table = target.querySelector<HTMLTableElement>('[data-testid="ranking-compare"]');
    expect(table).not.toBeNull();
    expect(table!.caption?.textContent?.trim()).toBe('Ranking');
    const headings = [...table!.querySelectorAll('thead th[scope="col"]')].map((th) => th.textContent?.trim());
    expect(headings.slice(1)).toEqual(['Other', 'questions.answers.yourAnswer']);
    expect(target.querySelector('[data-testid="ranking-display"]')).toBeNull();
    expect(target.querySelector('[data-testid="opinion-ranking-heading"]')).toBeNull();
  });

  it('heads the answer as yours when it is the one ranking there in a comparison', () => {
    mountDisplay({ answer: { value: ['b'] }, compare: [{ entity: entityStub('Other'), answer: null }] });
    expect(target.querySelector('[data-testid="opinion-ranking-heading"]')?.textContent?.trim()).toBe(
      'questions.answers.yourAnswer'
    );
    expect(displayLabels(target)).toEqual(['B']);
    expect(target.querySelector('[data-testid="ranking-compare"]')).toBeNull();
  });

  it('heads the other ranking by whose it is when it is the one ranking there', () => {
    mountDisplay({
      answer: { value: ['gone'] },
      compare: [{ entity: entityStub('Other'), answer: { value: ['c', 'a'] } }]
    });
    expect(target.querySelector('[data-testid="opinion-ranking-heading"]')?.textContent?.trim()).toBe('Other');
    expect(displayLabels(target)).toEqual(['C', 'A']);
    expect(target.querySelector('[data-testid="ranking-compare"]')).toBeNull();
  });

  it('moves focus to the first unranked choice through its focus function', () => {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: { question: rankingQuestion(), answer: { value: ['b'] }, mode: 'answer' }
    });
    flushSync();
    (component as { focus: () => void }).focus();
    expect(document.activeElement).toBe(poolButton(target, 'A'));
  });

  it('passes the caller’s disabled, class and description on to the ranking input', () => {
    const description = document.createElement('p');
    description.id = 'caller-note';
    document.body.append(description);
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: {
        question: rankingQuestion('question-ranking', { minSelections: 1 }),
        answer: { value: ['b'] },
        mode: 'answer',
        disabled: true,
        class: 'caller-class',
        'aria-describedby': 'caller-note'
      }
    });
    flushSync();
    const group = target.querySelector('[role="group"]');
    expect(group?.classList.contains('caller-class')).toBe(true);
    expect(group?.getAttribute('aria-describedby')?.split(' ')[0]).toBe('caller-note');
    const buttons = [...target.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button.disabled).toBe(true);
    description.remove();
  });

  it('colours the count sentence with warnUnmetConstraint while nothing is ranked', () => {
    mountHarness({ question: rankingQuestion(), warnUnmetConstraint: true });
    expect(target.querySelector('[data-testid="ranking-count"]')?.getAttribute('data-unmet')).toBe('true');
  });

  it('still sets valid to true for a single-choice question', () => {
    const h = mountHarness({ question: rankingQuestion() });
    h.setQuestion(
      new SingleChoiceOrdinalQuestion({
        data: {
          id: 'question-single',
          type: QUESTION_TYPE.SingleChoiceOrdinal,
          name: 'Single',
          categoryId: 'X',
          choices: [
            { id: 'no', label: 'No', normalizableValue: 0 },
            { id: 'yes', label: 'Yes', normalizableValue: 1 }
          ]
        },
        root
      })
    );

    const radio = target.querySelector<HTMLInputElement>('input[type="radio"][value="yes"]');
    expect(radio).not.toBeNull();
    // The key reaches the radio's handler, which reports the choice.
    radio!.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    flushSync();

    expect(h.records.length).toBeGreaterThan(0);
    for (const record of h.records) expect(record).toEqual({ value: 'yes', valid: true });
  });
});

describe('OpinionQuestionInput with a ranking question with range labels', () => {
  const RANGE = { top: 'Most important', bottom: 'Least important' };

  function labelledQuestion(): PreferenceOrderQuestion {
    return new PreferenceOrderQuestion({
      data: {
        id: 'question-labelled',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Ranking',
        categoryId: 'X',
        choices: CHOICES,
        customData: { rangeLabels: RANGE }
      },
      root
    });
  }

  function text(testId: string): string | undefined {
    return target.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  }

  it('shows the question’s range labels around the ranking input in answer mode', () => {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: { question: labelledQuestion(), mode: 'answer' }
    });
    flushSync();
    expect(text('ranking-range-top')).toBe(RANGE.top);
    expect(text('ranking-range-bottom')).toBe(RANGE.bottom);
  });

  it('shows them in display mode on one ranking and on two compared', () => {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: { question: labelledQuestion(), mode: 'display', answer: { value: ['a', 'b'] } }
    });
    flushSync();
    expect(text('ranking-display-range-top')).toBe(RANGE.top);
    expect(text('ranking-display-range-bottom')).toBe(RANGE.bottom);
    unmount(component);
    target.remove();
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: {
        question: labelledQuestion(),
        mode: 'display',
        answer: { value: ['a', 'b'] },
        compare: [{ entity: entityStub('TP'), answer: { value: ['b'] } }]
      }
    });
    flushSync();
    expect(text('ranking-compare-range-top')).toBe(RANGE.top);
    expect(text('ranking-compare-range-bottom')).toBe(RANGE.bottom);
  });
});

describe('OpinionQuestionInput with the answers of others', () => {
  function markers(): Array<[string | undefined, string | undefined]> {
    return [...target.querySelectorAll<HTMLElement>('[data-testid="entity-selected-answer"]')].map((marker) => [
      marker.textContent?.trim(),
      marker.closest('label')?.querySelector('input')?.value
    ]);
  }

  function render(question: AnyQuestionVariant, ...answers: Array<unknown>): void {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: {
        question,
        mode: 'display',
        compare: answers.map((value, i) => ({
          entity: entityStub(`P${i}`),
          answer: value === undefined ? null : { value }
        }))
      }
    });
    flushSync();
  }

  it('marks each on the choice picked, counting an answer the question does not accept as none', () => {
    const question = new MultipleChoiceCategoricalQuestion({
      data: {
        id: 'question-compared',
        type: QUESTION_TYPE.MultipleChoiceCategorical,
        name: 'Compared',
        categoryId: 'X',
        choices: CHOICES
      },
      root
    });
    render(question, ['a', 'b'], undefined, ['gone'], ['b']);
    expect(markers()).toEqual([
      ['P0', 'a'],
      ['P0', 'b'],
      ['P3', 'b']
    ]);
  });
});

describe('OpinionQuestionInput with a multiple-choice question', () => {
  function multipleChoiceQuestion(bounds: { minSelections?: number; maxSelections?: number }): AnyQuestionVariant {
    return new MultipleChoiceCategoricalQuestion({
      data: {
        id: 'question-multiple',
        type: QUESTION_TYPE.MultipleChoiceCategorical,
        name: 'Multiple',
        categoryId: 'X',
        choices: CHOICES,
        ...bounds
      },
      root
    });
  }

  function toggle(id: string): void {
    target.querySelector<HTMLInputElement>(`input[type="checkbox"][value="${id}"]`)!.click();
    flushSync();
  }

  it("bubbles every change with the bound valid set by the question's own bounds", () => {
    const h = mountHarness({ question: multipleChoiceQuestion({ minSelections: 2, maxSelections: 2 }) });

    toggle('a');
    toggle('b');
    toggle('c');

    expect(h.records).toEqual([
      { value: ['a'], valid: false },
      { value: ['a', 'b'], valid: true },
      { value: ['a', 'b', 'c'], valid: false }
    ]);
  });

  it('counts an empty selection as no answer when the question sets its least number to zero', () => {
    const h = mountHarness({ question: multipleChoiceQuestion({ minSelections: 0 }), answer: { value: ['a'] } });

    toggle('a');
    toggle('b');

    expect(h.records).toEqual([
      { value: [], valid: false },
      { value: ['b'], valid: true }
    ]);
  });
});

describe('OpinionQuestionInput forwards onConfirm', () => {
  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    target?.remove();
  });

  /** Mount the input with spies recording the order of the callbacks. */
  function mountWithSpies(question: AnyQuestionVariant, withConfirm = true) {
    const calls = new Array<string>();
    const onChange = vi.fn((d: { value: unknown }) => calls.push(`change:${String(d.value)}`));
    const onConfirm = vi.fn((d: { question: AnyQuestionVariant }) => calls.push(`confirm:${d.question.id}`));
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: { question, onChange, ...(withConfirm ? { onConfirm } : {}) }
    });
    flushSync();
    return { calls, onConfirm };
  }

  /** The radio of the choice `value`. */
  function radio(value: string): HTMLInputElement {
    const found = target.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`);
    expect(found).not.toBeNull();
    return found!;
  }

  /** A two-choice ordinal question. */
  function ordinal(): SingleChoiceOrdinalQuestion {
    return new SingleChoiceOrdinalQuestion({
      data: {
        id: 'question-ordinal',
        type: QUESTION_TYPE.SingleChoiceOrdinal,
        name: 'Ordinal',
        categoryId: 'X',
        choices: [
          { id: 'a', label: 'A', normalizableValue: 0 },
          { id: 'b', label: 'B', normalizableValue: 1 }
        ]
      },
      root
    });
  }

  it('calls onChange and then onConfirm on a pointer click of a single-choice question', () => {
    const { calls, onConfirm } = mountWithSpies(ordinal());
    radio('b').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    flushSync();
    expect(calls).toEqual(['change:b', 'confirm:question-ordinal']);
    expect(Object.keys(onConfirm.mock.calls[0][0])).toEqual(['question']);
  });

  it('calls onChange with true and then onConfirm on Enter on yes of a boolean question', () => {
    const question = new BooleanQuestion({
      data: { id: 'question-boolean', type: QUESTION_TYPE.Boolean, name: 'Boolean', categoryId: 'X' },
      root
    });
    const { calls } = mountWithSpies(question);
    const yes = radio('yes');
    yes.focus();
    yes.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    flushSync();
    yes.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true, cancelable: true }));
    flushSync();
    expect(calls).toEqual(['change:true', 'confirm:question-boolean']);
  });

  it('works without onConfirm', () => {
    const { calls } = mountWithSpies(ordinal(), false);
    expect(() => {
      radio('a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      flushSync();
    }).not.toThrow();
    expect(calls).toEqual(['change:a']);
  });
});

describe('OpinionQuestionInput with filling instructions', () => {
  const FILLING_INFO = '1 = most important.';
  const INFO = '[data-testid="opinion-question-filling-info"]';
  const base = { name: 'Question', categoryId: 'X' };

  /** A question of each supported type, with the selector of the element its instructions describe. */
  const SUPPORTED: Array<{ kind: string; question: AnyQuestionVariant; described: string }> = [
    {
      kind: 'single-choice',
      question: new SingleChoiceOrdinalQuestion({
        data: {
          ...base,
          id: 'filling-single',
          type: QUESTION_TYPE.SingleChoiceOrdinal,
          choices: [
            { id: 'a', label: 'A', normalizableValue: 0 },
            { id: 'b', label: 'B', normalizableValue: 1 }
          ]
        },
        root
      }),
      described: 'fieldset'
    },
    {
      kind: 'boolean',
      question: new BooleanQuestion({ data: { ...base, id: 'filling-boolean', type: QUESTION_TYPE.Boolean }, root }),
      described: 'fieldset'
    },
    {
      kind: 'multiple-choice',
      question: new MultipleChoiceCategoricalQuestion({
        data: { ...base, id: 'filling-multiple', type: QUESTION_TYPE.MultipleChoiceCategorical, choices: CHOICES },
        root
      }),
      described: 'fieldset'
    },
    {
      kind: 'number',
      question: new NumberQuestion({
        data: { ...base, id: 'filling-number', type: QUESTION_TYPE.Number, min: 0, max: 10 },
        root
      }),
      described: 'input[type="range"]'
    },
    { kind: 'ranking', question: rankingQuestion('filling-ranking'), described: '[role="group"]' }
  ];

  function mountInput(props: OpinionQuestionInputProps): void {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: { fillingInfo: FILLING_INFO, ...props }
    });
    flushSync();
  }

  function describedBy(element: Element | null): Array<string> {
    expect(element).not.toBeNull();
    return (element!.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  }

  it.each(SUPPORTED)('shows them for a $kind question and describes its input by them', ({ question, described }) => {
    mountInput({ question, 'aria-describedby': 'caller-note' });

    const info = target.querySelector(INFO);
    expect(info?.textContent).toBe(FILLING_INFO);
    expect(info?.id).toBeTruthy();
    const ids = describedBy(target.querySelector(described));
    expect(ids).toContain(info!.id);
    expect(ids).toContain('caller-note');
    expect(target.querySelectorAll(`[aria-describedby~="${info!.id}"]`)).toHaveLength(1);
  });

  it.each(SUPPORTED)('shows none for a $kind question in display mode', ({ question, described }) => {
    mountInput({ question, mode: 'display', answer: { value: ['a'] } });

    expect(target.querySelector(INFO)).toBeNull();
    expect(target.querySelector(described)?.hasAttribute('aria-describedby') ?? false).toBe(false);
  });

  it('keeps them in view, and as the description, after a choice is ranked', async () => {
    mountInput({ question: rankingQuestion('filling-ranking') });

    await press(poolButton(target, 'B'));

    expect(rankedLabels(target)).toEqual(['B']);
    const info = target.querySelector(INFO);
    expect(info?.textContent).toBe(FILLING_INFO);
    expect(describedBy(target.querySelector('[role="group"]'))).toContain(info!.id);
  });

  it('shows none under the message for an unsupported question', () => {
    mountInput({
      question: new TextQuestion({ data: { ...base, id: 'filling-text', type: QUESTION_TYPE.Text }, root })
    });

    expect(target.textContent).toContain('error.unsupportedQuestion');
    expect(target.querySelector(INFO)).toBeNull();
  });
});
