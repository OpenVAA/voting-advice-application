/**
 * The questions layout, mounted for real on its first question against a fake voter context, with the real `MainContent`, question input and question actions below it.
 *
 * What this file holds: where Back on the first question leads. That is the questions intro while it is shown, otherwise the main intro, or the front page when the project skips the main intro. And when the question whether to save the answers takes the question's place, and that the question's video waits for the choice.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. Messages are their keys, and a route is its name.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toQuestionBlocks } from '#lib/contexts/utils/questionBlocks.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { AnswerSavingPromptMode } from '@openvaa/app-shared';
import type { AnswerSavingChoice } from '#lib/contexts/voter/answerSavingState.svelte.ts';

const dataRoot = new DataRoot();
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
    }
  ]
});
const questions = [dataRoot.getQuestion('question-1')];

/** The question's stored video, set by the test that needs one. */
const VIDEO = { title: { en: 'Agree?' }, sources: ['/media/q.webm'], poster: '/media/q.jpg' };

const videoLoad = vi.fn();

const box = $state({
  questionsIntro: false,
  skipIntro: false,
  prompt: 'beforeQuestions' as AnswerSavingPromptMode,
  choice: 'session' as AnswerSavingChoice | undefined,
  questions
});

const context = {
  t: (key: string) => key,
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  locale: 'en',
  locales: ['en'],
  darkMode: false,
  appType: { current: 'voter' },
  getRoute: { current: (route: string) => `/route/${route}` },
  track: () => undefined,
  answerSaving: {
    expiry: { type: 'never' },
    get choice() {
      return box.choice;
    },
    choose: () => undefined
  },
  answers: { answers: {}, setAnswer: () => undefined, deleteAnswer: () => undefined },
  questionWeights: { enabled: false, options: [] },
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
  beforeNavigate: () => undefined
}));
vi.mock('$app/state', () => ({
  page: { params: { questionId: 'question-1' }, url: new URL('http://localhost/questions/question-1') }
}));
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

const Layout = (await import('./+layout.svelte')).default;

let teardown: (() => void) | undefined;

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const children = createRawSnippet(() => ({ render: () => '<p></p>' }));
  const component = mount(Layout, { target, props: { children } });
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
  box.questions = questions;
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
    ['takes the place of the question for a voter who has not chosen', 'beforeQuestions', undefined, true],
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
