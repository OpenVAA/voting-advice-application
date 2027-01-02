/**
 * The question view, drawn by the real host from the table of screens on the first question, against a fake voter context, with the real questions frame, parts, `MainContent`, question input and question actions.
 *
 * What this file holds: where Back on the first question leads. That is the questions intro while it is shown, otherwise the main intro, or the front page when the project skips the main intro. When the question whether to save the answers takes the place of the question. And how the answer input follows the stored answer.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. Messages are their keys, and a route is its name.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toQuestionBlocks } from '#lib/contexts/utils/questionBlocks.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { AnswerSavingPromptMode } from '@openvaa/app-shared';
import type { AnswerSavingChoice } from '#lib/privacy/answerSavingState.svelte.ts';

const dataRoot = new DataRoot();
dataRoot.provideElectionData([{ id: 'election', name: 'Election', constituencyGroupIds: ['country'] }]);
dataRoot.provideConstituencyData({
  groups: [{ id: 'country', name: 'Country', constituencyIds: ['country'] }],
  constituencies: [{ id: 'country', name: 'Country' }]
});
dataRoot.provideQuestionData({
  categories: [{ id: 'category', name: 'Opinions', type: 'opinion' }],
  questions: [
    {
      id: 'question-1',
      type: QUESTION_TYPE.SingleChoiceOrdinal,
      name: 'Agree?',
      categoryId: 'category',
      choices: [
        { id: 'no', label: 'No', normalizableValue: 0 },
        { id: 'yes', label: 'Yes', normalizableValue: 1 }
      ]
    },
    ...['many-1', 'many-2'].map((id) => ({
      id,
      type: QUESTION_TYPE.MultipleChoiceCategorical,
      name: 'Pick two',
      categoryId: 'category',
      choices: ['a', 'b', 'c'].map((id) => ({ id, label: id.toUpperCase() })),
      minSelections: 2
    }))
  ]
});
const questions = ['question-1', 'many-1', 'many-2'].map((id) => dataRoot.getQuestion(id));

/** The question's stored video, set by the test that needs one. */
const VIDEO = { title: { en: 'Agree?' }, sources: ['/media/q.webm'], poster: '/media/q.jpg' };

const videoLoad = vi.fn();

const box = $state({
  questionsIntro: false,
  skipIntro: false,
  prompt: 'beforeQuestions' as AnswerSavingPromptMode,
  choice: 'session' as AnswerSavingChoice | undefined,
  questions,
  questionId: 'question-1',
  answers: {} as Record<string, { value: unknown }>
});

// As the real state does, every change gives all answers a new identity.
const setAnswer = vi.fn((id: string, value: unknown) => {
  box.answers = { ...structuredClone($state.snapshot(box.answers)), [id]: { value } };
});
const deleteAnswer = vi.fn((id: string) => {
  const { [id]: _deleted, ...rest } = structuredClone($state.snapshot(box.answers));
  box.answers = rest;
});

const context = {
  t: (key: string) => key,
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  locale: 'en',
  locales: ['en'],
  darkMode: false,
  appType: { current: 'voter' },
  getRoute: { current: (to: string | { route: string }) => `/route/${typeof to === 'string' ? to : to.route}` },
  track: () => undefined,
  answerSaving: {
    expiry: { type: 'never' },
    get choice() {
      return box.choice;
    },
    choose: () => undefined
  },
  answers: {
    get answers() {
      return box.answers;
    },
    setAnswer,
    deleteAnswer
  },
  questionWeights: { enabled: false, options: [], resetWeight: () => undefined },
  resultsPreview: undefined,
  autoAdvance: false,
  dataRoot,
  selectedElections: [],
  selectedConstituencies: [],
  get opinionQuestions() {
    return box.questions;
  },
  selectedQuestionBlocks: toQuestionBlocks([questions]),
  get appSettings() {
    return {
      ...staticSettings,
      ...dynamicSettings,
      answerSaving: { ...dynamicSettings.answerSaving, prompt: box.prompt },
      frontPage: { ...dynamicSettings.frontPage, skipIntro: box.skipIntro },
      questions: {
        ...dynamicSettings.questions,
        questionsIntro: { ...dynamicSettings.questions.questionsIntro, show: box.questionsIntro }
      }
    };
  }
};

const goto = vi.fn(async (_address: string, _options?: unknown) => undefined);

vi.mock('$app/navigation', () => ({
  goto: (address: string, options?: unknown) => goto(address, options),
  beforeNavigate: () => undefined,
  afterNavigate: () => undefined
}));
vi.mock('$app/state', () => ({
  page: {
    route: { id: '/(voters)/(located)/questions/[questionId]' },
    get params() {
      return { questionId: box.questionId };
    },
    url: new URL('http://localhost/questions/question-1'),
    data: {}
  }
}));
// The data of the located views is the business of its own tests.
vi.mock('./screens/LocatedData.svelte', () => ({ default: () => undefined }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    progress: { max: 0, current: { set: () => undefined } },
    video: { hasContent: false, load: videoLoad },
    setRouteTitle: () => undefined,
    pageStyles: { push: () => () => undefined, use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

stubMatchMedia();

const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
// The layout of the located views, which these cases do not mount, has let the visit in and read the data.
Object.assign(withFlow(context).flow, { visit: 'admitted', data: 'ready' });

const Host = (await import('./VoterViewHost.svelte')).default;

let teardown: (() => void) | undefined;

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Host, { target, props: {} });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

afterEach(() => {
  teardown?.();
  teardown = undefined;
  goto.mockClear();
  videoLoad.mockClear();
  setAnswer.mockClear();
  deleteAnswer.mockClear();
  Object.assign(box, { questions, questionId: 'question-1', answers: {} });
});

describe('Back on the first question', () => {
  it.each([
    ['the questions intro while it is shown', { questionsIntro: true, skipIntro: true }, 'Questions'],
    ['the main intro without the questions intro', { questionsIntro: false, skipIntro: false }, 'Intro'],
    ['the front page when the project also skips the main intro', { questionsIntro: false, skipIntro: true }, 'Home']
  ])('leads to %s', (_case, settings, route) => {
    Object.assign(box, settings);
    const target = render();
    target.querySelector<HTMLButtonElement>('[data-testid="question-previous"]')!.click();
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto.mock.calls[0][0]).toBe(`/route/${route}`);
  });
});

describe('The question whether to save the answers', () => {
  it.each([
    [
      'gives the place of the question to the view shown for a voter who has not chosen',
      'beforeQuestions',
      undefined,
      true
    ],
    ['is not asked of a voter who has chosen', 'beforeQuestions', 'device', false],
    ['leaves the question in place when the popup asks', 'popup', undefined, false],
    ['is not asked when the project never asks', 'never', undefined, false]
  ] as const)('%s', (_case, prompt, choice, asks) => {
    Object.assign(box, { prompt, choice });
    const target = render();
    expect(!!target.querySelector('[data-testid="voter-answer-saving-save"]')).toBe(asks);
    expect(!!target.querySelector('[data-testid="question-previous"]')).toBe(!asks);
  });

  it('is not asked when there are no questions', () => {
    Object.assign(box, { prompt: 'beforeQuestions', choice: undefined, questions: [] });
    expect(render().querySelector('[data-testid="voter-answer-saving-save"]')).toBeNull();
  });

  it('has no accessibility violation', async () => {
    Object.assign(box, { prompt: 'beforeQuestions', choice: undefined });
    await expectNoAxeViolations(render());
  });

  it("holds back the question's video until the voter has chosen", () => {
    const { customData } = questions[0].data;
    questions[0].data.customData = { ...customData, video: VIDEO };
    try {
      Object.assign(box, { prompt: 'beforeQuestions', choice: undefined });
      render();
      expect(videoLoad).not.toHaveBeenCalled();
      box.choice = 'device';
      flushSync();
      expect(videoLoad).toHaveBeenCalledExactlyOnceWith(VIDEO);
    } finally {
      questions[0].data.customData = customData;
    }
  });
});

describe('A multiple-choice answer', () => {
  function inputs(target: HTMLElement): Array<HTMLInputElement> {
    return [...target.querySelectorAll<HTMLInputElement>('[data-testid="opinion-question-input"] input')];
  }
  function checked(target: HTMLElement): Array<boolean> {
    return inputs(target).map((input) => input.checked);
  }
  function renderMany(value?: Array<string>): HTMLElement {
    Object.assign(box, {
      prompt: 'never',
      choice: undefined,
      questionId: 'many-1',
      answers: value ? { 'many-1': { value } } : {}
    });
    return render();
  }
  function pick(target: HTMLElement, index: number): void {
    inputs(target)[index].click();
    flushSync();
  }

  it('changed beside the page is taken over, and the next pick builds on it', () => {
    const target = renderMany(['a', 'b']);
    setAnswer('many-1', ['b', 'c']);
    flushSync();
    expect(checked(target)).toEqual([false, true, true]);
    pick(target, 0);
    expect(setAnswer).toHaveBeenLastCalledWith('many-1', ['b', 'c', 'a']);
    expect(checked(target)).toEqual([true, true, true]);
  });

  it('given on the page leaves the input mounted, also while it is unfinished', () => {
    const target = renderMany();
    const [input] = inputs(target);
    pick(target, 0);
    pick(target, 0);
    expect(deleteAnswer).not.toHaveBeenCalled();
    pick(target, 0);
    pick(target, 1);
    expect(setAnswer).toHaveBeenLastCalledWith('many-1', ['a', 'b']);
    pick(target, 1);
    expect(deleteAnswer).toHaveBeenCalledExactlyOnceWith('many-1');
    expect(checked(target)).toEqual([true, false, false]);
    expect(inputs(target)[0]).toBe(input);
  });

  it('to another question, or another question itself, leaves the input mounted', () => {
    const target = renderMany(['a', 'b']);
    const [input] = inputs(target);
    setAnswer('question-1', 'yes');
    flushSync();
    expect(inputs(target)[0]).toBe(input);
    box.questionId = 'many-2';
    flushSync();
    expect(checked(target)).toEqual([false, false, false]);
    expect(target.querySelectorAll('[data-testid="opinion-question-input"]')).toHaveLength(1);
  });

  it('is cleared from the input when it is deleted with the button', () => {
    const target = renderMany(['a', 'b']);
    target.querySelector<HTMLButtonElement>('[data-testid="question-delete"]')!.click();
    flushSync();
    expect(deleteAnswer).toHaveBeenCalledExactlyOnceWith('many-1');
    expect(checked(target)).toEqual([false, false, false]);
  });
});
