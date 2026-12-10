/**
 * `QuestionInput` with a question type that has no input kind.
 *
 * A ranking question has no input yet, so `QuestionInput` renders the unsupported-question message instead of an `Input`, with or without an answer. A multiple-choice categorical question still renders its multi-select input.
 */

import { DataRoot, MultipleChoiceCategoricalQuestion, PreferenceOrderQuestion, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

function mountInput(question: AnyQuestionVariant, answer?: { value: unknown }): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(QuestionInput, { target, props: { question, answer } });
  flushSync();
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('QuestionInput', () => {
  const root = new DataRoot();
  const ranking = new PreferenceOrderQuestion({
    data: {
      id: 'question-ranking',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Ranking',
      categoryId: 'X',
      choices: CHOICES
    },
    root
  });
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

  it('renders the unsupported-question message and no input for a ranking question', () => {
    mountInput(ranking);
    expect(target.textContent).toContain(UNSUPPORTED);
    expect(target.querySelector('input, select, textarea, [role="combobox"]')).toBeNull();
  });

  it('renders the same message for a ranking question with an answer', () => {
    mountInput(ranking, { value: ['choice-2', 'choice-1'] });
    expect(target.textContent).toContain(UNSUPPORTED);
    expect(target.querySelector('input, select, textarea, [role="combobox"]')).toBeNull();
  });

  it('still renders the multi-select input for a multiple-choice categorical question', () => {
    mountInput(multipleChoice);
    expect(target.textContent).not.toContain(UNSUPPORTED);
    expect(target.querySelector('[role="combobox"]')).not.toBeNull();
  });
});
