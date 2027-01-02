/**
 * The state of the question view over a fake context and a fake flow: which question is shown, and what its acts do.
 */

import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toQuestionBlocks } from '#lib/contexts/utils/questionBlocks.ts';
import { DELAY } from '#lib/utils/timing.ts';
import { QuestionState } from './questionState.svelte';
import type { Resolution, Steps } from './controller';

const dataRoot = new DataRoot();
dataRoot.provideElectionData([{ id: 'election', name: 'Election', constituencyGroupIds: [] }]);
dataRoot.provideQuestionData({
  categories: [{ id: 'category', name: 'Opinions', type: 'opinion' }],
  questions: [
    {
      id: 'single',
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      name: 'Agree?',
      categoryId: 'category',
      choices: [
        { id: 'no', label: 'No', normalizableValue: 0 },
        { id: 'yes', label: 'Yes', normalizableValue: 1 }
      ]
    },
    {
      id: 'many',
      type: QUESTION_TYPE.MultipleChoiceCategorical,
      name: 'Pick two',
      categoryId: 'category',
      choices: ['a', 'b', 'c'].map((id) => ({ id, label: id })),
      minSelections: 2
    }
  ]
});
const questions = ['single', 'many'].map((id) => dataRoot.getQuestion(id));

const NEXT = { intent: { view: 'question', questionId: 'many' }, label: 'next' } as const;
const RESULTS = { intent: { view: 'results' }, label: 'results' } as const;

function setup({
  questionId = 'single',
  view = 'question',
  forwarded = false,
  autoAdvance = true,
  next = NEXT as Steps['next']
} = {}) {
  const box = $state({ answers: {} as Record<string, { value: unknown }>, questionId, view });
  const context = {
    answers: {
      get answers() {
        return box.answers;
      },
      setAnswer: vi.fn((id: string, value: unknown) => void (box.answers = { ...box.answers, [id]: { value } })),
      deleteAnswer: vi.fn((id: string) => {
        const { [id]: _deleted, ...rest } = box.answers;
        box.answers = rest;
      })
    },
    autoAdvance,
    dataRoot,
    firstQuestionId: null as string | null,
    matches: {},
    opinionQuestionCategories: dataRoot.questionCategories,
    questionWeights: { resetWeight: vi.fn() },
    selectedQuestionBlocks: toQuestionBlocks([questions]),
    selectedQuestionCategoryIds: [] as Array<string>,
    track: vi.fn()
  };
  const flow = {
    get resolution() {
      return { view: box.view, questionId: box.questionId, forwarded } as Resolution;
    },
    steps: { next, previous: undefined } as Steps,
    go: vi.fn()
  };
  return { box, context, flow, state: new QuestionState(context as never, flow) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('the shown question', () => {
  it('is the one the controller shows, with its place and its answer', () => {
    const { state, box } = setup({ questionId: 'many' });
    box.answers = { many: { value: ['a', 'b'] } };
    expect(state.question?.id).toBe('many');
    expect(state.block?.index).toBe(1);
    expect(state.answer?.value).toEqual(['a', 'b']);
    expect(state.answered).toBe(true);
  });

  it('is none while another view is shown', () => {
    const { state } = setup({ view: 'answerSaving' });
    expect(state.question).toBeUndefined();
    expect(state.answer).toBeUndefined();
  });

  it('is none while the controller leads on to it from another address', () => {
    expect(setup({ forwarded: true }).state.question).toBeUndefined();
  });
});

describe('an answer', () => {
  it('is stored', () => {
    const { state, context } = setup();
    state.setAnswer('yes');
    expect(context.answers.setAnswer).toHaveBeenCalledExactlyOnceWith('single', 'yes');
  });

  it('with nothing selected, or a selection that cannot be stored, removes the stored one and stores nothing', () => {
    const { state, context, box } = setup({ questionId: 'many' });
    state.setAnswer([]);
    expect(context.answers.deleteAnswer).not.toHaveBeenCalled();
    box.answers = { many: { value: ['a', 'b'] } };
    state.inputValid = false;
    expect(state.answered).toBe(false);
    state.setAnswer(['a']);
    expect(context.answers.deleteAnswer).toHaveBeenCalledExactlyOnceWith('many');
    expect(context.answers.setAnswer).not.toHaveBeenCalled();
  });

  it('that cannot be stored is a matter of its own question', () => {
    const { state, box } = setup({ questionId: 'many' });
    state.inputValid = false;
    expect(state.inputValid).toBe(false);
    box.questionId = 'single';
    expect(state.inputValid).toBe(true);
    state.inputValid = true;
    box.questionId = 'many';
    expect(state.inputValid).toBe(false);
  });

  it('is removed with the importance given to the question', () => {
    const { state, context } = setup();
    state.deleteAnswer();
    expect(context.answers.deleteAnswer).toHaveBeenCalledExactlyOnceWith('single');
    expect(context.questionWeights.resetWeight).toHaveBeenCalledExactlyOnceWith('single');
  });
});

describe('a confirmed answer', () => {
  it('moves on after a moment, and the inputs wait meanwhile', () => {
    const { state, flow } = setup();
    state.setAnswer('yes');
    state.confirm();
    expect(state.waiting).toBe(true);
    expect(flow.go).not.toHaveBeenCalled();
    vi.advanceTimersByTime(DELAY.md);
    expect(flow.go).toHaveBeenCalledExactlyOnceWith(NEXT.intent, { reset: false });
    expect(state.waiting).toBe(false);
  });

  it.each([
    ['the app does not advance by itself', { autoAdvance: false }, 'yes'],
    ['the question has many choices to make', { questionId: 'many' }, ['a', 'b']],
    ['there is no answer', {}, undefined]
  ])('stays when %s', (_case, options, value) => {
    const { state, flow } = setup(options);
    if (value !== undefined) state.setAnswer(value);
    state.confirm();
    vi.runAllTimers();
    expect(state.waiting).toBe(false);
    expect(flow.go).not.toHaveBeenCalled();
  });
});

describe('a step', () => {
  it('is tracked with the place of the question and taken', () => {
    const { state, context, flow } = setup();
    state.skip();
    expect(context.track).toHaveBeenCalledExactlyOnceWith('question_skip', { questionIndex: 0 });
    expect(flow.go).toHaveBeenCalledExactlyOnceWith(NEXT.intent, { reset: false });
  });

  it('to another view starts at its top', () => {
    const { state, flow } = setup({ next: RESULTS });
    state.next();
    expect(flow.go).toHaveBeenCalledExactlyOnceWith(RESULTS.intent, { reset: true });
  });

  it('that the controller does not offer is not taken', () => {
    const { state, flow } = setup();
    state.previous();
    expect(flow.go).not.toHaveBeenCalled();
  });
});

it('starts the answering from the shown question with every category chosen', () => {
  const { state, context } = setup({ questionId: 'many' });
  state.startFromHere();
  expect(context.selectedQuestionCategoryIds).toEqual(['category']);
  expect(context.firstQuestionId).toBe('many');
  expect(context.track).toHaveBeenCalledExactlyOnceWith('question_startFrom', { questionId: 'many' });
});

it('shows the entity of the preview until the drawer is closed', () => {
  const { state } = setup();
  const entity = { id: 'candidate' } as never;
  expect(state.previewEntity).toBeUndefined();
  state.openPreview(entity);
  expect(state.previewEntity).toBeDefined();
  state.closePreview();
  expect(state.previewEntity).toBeUndefined();
});
