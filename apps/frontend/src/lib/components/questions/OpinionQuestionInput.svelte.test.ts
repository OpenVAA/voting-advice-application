/**
 * `OpinionQuestionInput` with a ranking question.
 *
 * A ranking is not a set of checkbox selections, so the voter's opinion input must not render it as a multiple-choice question; it renders the unsupported-question message instead.
 */

import { DataRoot, PreferenceOrderQuestion, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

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

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('OpinionQuestionInput', () => {
  it('renders the unsupported-question message and no checkbox for a ranking question', () => {
    const question = new PreferenceOrderQuestion({
      data: {
        id: 'question-ranking',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Ranking',
        categoryId: 'X',
        choices: [
          { id: 'choice-1', label: 'One' },
          { id: 'choice-2', label: 'Two' },
          { id: 'choice-3', label: 'Three' }
        ]
      },
      root: new DataRoot()
    });
    target = document.createElement('div');
    document.body.appendChild(target);
    component = mount(OpinionQuestionInput, { target, props: { question, mode: 'answer' } });
    flushSync();
    expect(target.textContent).toContain('error.unsupportedQuestion');
    expect(target.querySelector('input[type="checkbox"]')).toBeNull();
  });
});
