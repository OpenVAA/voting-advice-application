/**
 * `QuestionInput` with a ranking question and with a multiple-choice categorical one.
 *
 * A ranking question renders the `ranking` kind of `Input` with its choices, its effective bounds and its range labels, never the multi-select combobox or the unsupported-question message, and reports every change as `{ value, question }`. Its `focus` moves to the input's control. A multiple-choice categorical question still renders its multi-select input.
 */

import { DataRoot, MultipleChoiceCategoricalQuestion, PreferenceOrderQuestion, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { poolButton, poolButtons, press, rankedLabels } from '../ranking/__tests__/rankingTestHarness.svelte';
import type { CustomData } from '@openvaa/app-shared';
import type { AnyQuestionVariant } from '@openvaa/data';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const QuestionInput = (await import('./QuestionInput.svelte')).default;

/** The unsupported-question message as the mocked `t` renders it. */
const UNSUPPORTED = 'error.unsupportedQuestion';

const CHOICES = [
  { id: 'choice-1', label: 'One' },
  { id: 'choice-2', label: 'Two' },
  { id: 'choice-3', label: 'Three' }
];

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function mountInput(
  question: AnyQuestionVariant,
  answer?: { value: unknown },
  onChange?: (change: { value: unknown; question: AnyQuestionVariant }) => void
): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(QuestionInput, { target, props: { question, answer, onChange } });
  flushSync();
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('QuestionInput', () => {
  const root = new DataRoot();
  function rankingQuestion(
    options: { minSelections?: number; maxSelections?: number; customData?: CustomData['Question'] } = {}
  ): PreferenceOrderQuestion {
    return new PreferenceOrderQuestion({
      data: {
        id: 'question-ranking',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Ranking',
        categoryId: 'X',
        choices: CHOICES,
        ...options
      },
      root
    });
  }
  const multipleChoice = new MultipleChoiceCategoricalQuestion({
    data: {
      id: 'question-multi',
      type: QUESTION_TYPE.MultipleChoiceCategorical,
      name: 'Multi',
      categoryId: 'X',
      choices: CHOICES
    },
    root
  });

  it('renders the ranking input for a ranking question, with no checkbox, combobox or unsupported-question message', async () => {
    mountInput(rankingQuestion());
    expect(poolButtons(target).map((b) => b.textContent?.trim())).toEqual(['One', 'Two', 'Three']);
    expect(target.querySelector('input[type="checkbox"]')).toBeNull();
    expect(target.querySelector('[role="combobox"]')).toBeNull();
    expect(target.textContent).not.toContain(UNSUPPORTED);

    await press(poolButton(target, 'Two'));

    expect(rankedLabels(target)).toEqual(['Two']);
    expect(target.querySelector('[data-remove]')).toBeNull();
  });

  it('passes the question’s bounds to the ranking input: a partial ranking has Remove buttons', async () => {
    mountInput(rankingQuestion({ minSelections: 1 }));

    await press(poolButton(target, 'Two'));

    expect(target.querySelector('[data-remove][data-index="0"]')).not.toBeNull();
  });

  it('draws the ranking’s count sentence in the warning colour while fewer than the fewest choices are ranked', async () => {
    mountInput(rankingQuestion({ minSelections: 2 }));
    function unmet(): string | null | undefined {
      return target.querySelector('[data-testid="ranking-count"]')?.getAttribute('data-unmet');
    }
    expect(unmet()).toBe('true');

    await press(poolButton(target, 'Two'));
    expect(unmet()).toBe('true');
    await press(poolButton(target, 'One'));

    expect(unmet()).toBeNull();
  });

  it('shows both range labels of a ranking question', () => {
    const rangeLabels = { top: 'Most important', bottom: 'Least important' };
    mountInput(rankingQuestion({ customData: { rangeLabels } }));
    function shown(end: 'top' | 'bottom'): string | undefined {
      return target.querySelector(`[data-testid="ranking-range-${end}"]`)?.textContent?.trim();
    }
    expect({ top: shown('top'), bottom: shown('bottom') }).toEqual(rangeLabels);
  });

  it('reports every change as the ranked ids with the question', async () => {
    const question = rankingQuestion();
    const onChange = vi.fn();
    mountInput(question, undefined, onChange);

    await press(poolButton(target, 'Three'));
    expect(onChange).toHaveBeenLastCalledWith({ value: ['choice-3'], question });
    await press(poolButton(target, 'One'));
    expect(onChange).toHaveBeenLastCalledWith({ value: ['choice-3', 'choice-1'], question });
  });

  it('renders a stored ranking without a choice the question no longer has', () => {
    mountInput(rankingQuestion({ minSelections: 1 }), { value: ['choice-2', 'gone', 'choice-1'] });
    expect(rankedLabels(target)).toEqual(['Two', 'One']);
    expect(poolButtons(target).map((b) => b.textContent?.trim())).toEqual(['Three']);
  });

  it('moves focus to the ranking’s first unranked choice through its focus function', () => {
    mountInput(rankingQuestion(), { value: ['choice-2'] });
    (component as { focus: () => void }).focus();
    expect(document.activeElement).toBe(poolButton(target, 'One'));
  });

  it('still renders the multi-select input for a multiple-choice categorical question', () => {
    mountInput(multipleChoice);
    expect(target.textContent).not.toContain(UNSUPPORTED);
    expect(target.querySelector('[role="combobox"]')).not.toBeNull();
  });
});
