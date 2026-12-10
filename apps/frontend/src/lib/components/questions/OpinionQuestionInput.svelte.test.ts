/**
 * `OpinionQuestionInput` with a ranking question.
 *
 * A ranking is not a set of checkbox selections: the ranking branch renders the ranking input with the question's choices and effective bounds, keeps the in-progress ranking per question across an answer the parent clears, and sets the bound `valid` from the class's `isAnswered` before every `onChange`, which the voter layout reads in the same call stack. In display mode the answer is shown locked.
 */

import { DataRoot, PreferenceOrderQuestion, QUESTION_TYPE, SingleChoiceOrdinalQuestion } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import BoundValidHarness from './__tests__/BoundValidHarness.svelte';
import { poolButton, poolButtons, press, rankedLabels } from '../ranking/__tests__/rankingTestHarness.svelte';
import type { Answer, AnyQuestionVariant } from '@openvaa/data';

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
  bounds: { min?: number; max?: number } = {}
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

afterEach(() => {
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
    const h = mountHarness({ question: rankingQuestion('question-top', { min: 1, max: 2 }) });

    await press(poolButton(target, 'A'));

    expect(h.records).toEqual([{ value: ['a'], valid: true }]);
  });

  it('bubbles an empty ranking on Start over, with valid false', async () => {
    const h = mountHarness({ question: rankingQuestion(), answer: { value: ['a', 'b', 'c'] } });

    await press(target.querySelector('[data-testid="ranking-start-over"]'));

    expect(h.records).toEqual([{ value: [], valid: false }]);
    expect(rankedLabels(target)).toEqual([]);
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

    await press(poolButton(target, 'B'));
    h.setQuestion(rankingQuestion('question-next'));
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCEMENT_DELAY_MS + 200));

    expect(target.querySelector('[data-testid="ranking-status"]')?.textContent?.trim()).toBe('');
  });

  it('keeps the in-progress ranking when the parent clears an incomplete answer', async () => {
    const h = mountHarness({ question: rankingQuestion() });

    await press(poolButton(target, 'B'));
    h.setAnswer(null);

    expect(rankedLabels(target)).toEqual(['B']);
  });

  it('shows the answer locked in display mode: the ranked rows, then the rest under the not-ranked caption', () => {
    mountHarness({
      question: rankingQuestion(),
      answer: { value: ['b'] },
      mode: 'display'
    });
    expect(rankedLabels(target)).toEqual(['B']);
    expect(target.querySelector('[data-ranked-item]')?.closest('li')?.textContent).toContain('1');
    expect(target.querySelector('[data-testid="ranking-not-ranked"]')).not.toBeNull();
    expect(
      [...target.querySelectorAll('[data-testid="ranking-unranked"] li')].map((li) => li.textContent?.trim())
    ).toEqual(['A', 'C']);
    expect(target.querySelector('button')).toBeNull();
  });

  it('draws nothing for the other answer in display mode', () => {
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: {
        question: rankingQuestion(),
        mode: 'display',
        answer: { value: ['b'] },
        otherAnswer: { value: ['c', 'a'] },
        otherLabel: 'Other'
      }
    });
    flushSync();
    expect(rankedLabels(target)).toEqual(['B']);
    expect(target.textContent).not.toContain('Other');
  });

  it('passes the caller’s disabled, class and description on to the ranking input', () => {
    const description = document.createElement('p');
    description.id = 'caller-note';
    document.body.append(description);
    component = mount(OpinionQuestionInput, {
      target: mountTarget(),
      props: {
        question: rankingQuestion('question-ranking', { min: 1 }),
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
    // The key reaches the radio's and its label's handlers, which both report the choice.
    radio!.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    flushSync();

    expect(h.records.length).toBeGreaterThan(0);
    for (const record of h.records) expect(record).toEqual({ value: 'yes', valid: true });
  });
});
