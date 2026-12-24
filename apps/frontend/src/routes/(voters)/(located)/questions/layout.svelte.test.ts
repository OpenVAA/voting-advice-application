/**
 * The questions layout, mounted for real on its first question against a fake voter context, with the real `MainContent`, question input and question actions below it.
 *
 * What this file holds: where Back on the first question leads. That is the questions intro while it is shown, otherwise the main intro, or the front page when the project skips the main intro.
 *
 * The fake context's members are getters over one box, as the real accessors are, and its data root is a real `DataRoot`. Messages are their keys, and a route is its name.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toQuestionBlocks } from '#lib/contexts/utils/questionBlocks.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';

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

const box = { questionsIntro: false, skipIntro: false };

const context = {
  t: (key: string) => key,
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  locale: 'en',
  locales: ['en'],
  darkMode: false,
  appType: { current: 'voter' },
  getRoute: { current: (route: string) => `/route/${route}` },
  track: () => undefined,
  answers: { answers: {}, setAnswer: () => undefined, deleteAnswer: () => undefined },
  questionWeights: { enabled: false, options: [] },
  resultsPreview: undefined,
  autoAdvance: false,
  dataRoot,
  selectedElections: [],
  selectedConstituencies: [],
  opinionQuestions: questions,
  selectedQuestionBlocks: toQuestionBlocks([questions]),
  get appSettings() {
    return {
      ...staticSettings,
      ...dynamicSettings,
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
    video: { hasContent: false, load: () => undefined },
    setRouteTitle: () => undefined,
    pageStyles: { push: () => () => undefined, use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

stubMatchMedia();

const Layout = (await import('./+layout.svelte')).default;

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  goto.mockClear();
});

describe('Back on the first question', () => {
  it.each([
    ['the questions intro while it is shown', { questionsIntro: true, skipIntro: true }, 'Questions'],
    ['the main intro without the questions intro', { questionsIntro: false, skipIntro: false }, 'Intro'],
    ['the front page when the project also skips the main intro', { questionsIntro: false, skipIntro: true }, 'Home']
  ])('leads to %s', (_case, settings, route) => {
    Object.assign(box, settings);
    const target = document.body.appendChild(document.createElement('div'));
    const children = createRawSnippet(() => ({ render: () => '<p></p>' }));
    const component = mount(Layout, { target, props: { children } });
    flushSync();
    teardown = () => {
      unmount(component);
      target.remove();
    };
    target.querySelector<HTMLButtonElement>('[data-testid="question-previous"]')!.click();
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto.mock.calls[0][0]).toBe(`/route/${route}`);
  });
});
