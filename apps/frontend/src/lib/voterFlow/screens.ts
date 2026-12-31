/**
 * The screen of each view, as the list of the parts that go into each place of the page frame.
 *
 * Three forms, from the least to the most taken apart:
 * - `'route'`: the screen is still the page of the view's own route.
 * - `{ whole }`: one component is the whole screen.
 * - `{ title, hero, heading, body, actions }`: the parts, each of which reads the view controller and the voter context by itself.
 */

import { Loading } from '#lib/components/loading/index.ts';
import { AnswerSavingPage } from '#lib/dynamic-components/answerSaving/index.ts';
import CategoryHeading from './parts/CategoryHeading.svelte';
import CategoryHero from './parts/CategoryHero.svelte';
import CategoryInfo from './parts/CategoryInfo.svelte';
import EmojiHero from './parts/EmojiHero.svelte';
import FullNotice from './parts/FullNotice.svelte';
import QuestionAnswer from './parts/question/QuestionAnswer.svelte';
import QuestionBackground from './parts/question/QuestionBackground.svelte';
import QuestionHero from './parts/question/QuestionHero.svelte';
import QuestionImportance from './parts/question/QuestionImportance.svelte';
import QuestionMatchesSoFar from './parts/question/QuestionMatchesSoFar.svelte';
import QuestionSetup from './parts/question/QuestionSetup.svelte';
import QuestionSteps from './parts/question/QuestionSteps.svelte';
import QuestionTitle from './parts/question/QuestionTitle.svelte';
import StepButtons from './parts/StepButtons.svelte';
import SuggestionButtons from './parts/SuggestionButtons.svelte';
import AboutScreen from './screens/AboutScreen.svelte';
import BookmarksScreen from './screens/BookmarksScreen.svelte';
import ConstituenciesScreen from './screens/ConstituenciesScreen.svelte';
import ElectionsScreen from './screens/ElectionsScreen.svelte';
import HomeScreen from './screens/HomeScreen.svelte';
import InfoScreen from './screens/InfoScreen.svelte';
import IntroScreen from './screens/IntroScreen.svelte';
import LoadErrorScreen from './screens/LoadErrorScreen.svelte';
import NominationsScreen from './screens/NominationsScreen.svelte';
import NotFoundScreen from './screens/NotFoundScreen.svelte';
import PrivacyScreen from './screens/PrivacyScreen.svelte';
import QuestionsIntroScreen from './screens/QuestionsIntroScreen.svelte';
import ResultsScreen from './screens/results/ResultsScreen.svelte';
import type { Component } from 'svelte';
import type { MainContentProps } from '#layouts/main/index.ts';
import type { VoterContext } from '../contexts/voter';
import type { ViewId } from './views';
import type { VoterFlow } from './voterFlow.svelte';

/** A part's properties, and when it is shown; always, when `when` is left out. */
export type PartOptions = {
  props?: Record<string, unknown>;
  when?: (ctx: VoterContext, flow: VoterFlow) => boolean;
};

/** A component, or a component with its options. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- reason: a part's properties are its own; the table pairs each with a matching literal
export type Part = Component<any> | [Component<any>, PartOptions];

export type PartsScreen = {
  title: (ctx: VoterContext, flow: VoterFlow) => string;
  /** Parts with no place on the page: what the view does to the frame around it. */
  setup?: Array<Part>;
  note?: Array<Part>;
  hero?: Array<Part>;
  heading?: Array<Part>;
  body?: Array<Part>;
  actions?: Array<Part>;
  /** Further properties of the page frame. */
  frame?: Pick<MainContentProps, 'noteRole' | 'noteClass'>;
  /** Whether the page has the tinted background. */
  tinted?: boolean;
};

export type ScreenSpec = 'route' | { whole: Component } | PartsScreen;

export const SCREENS: Record<Exclude<ViewId, 'maintenance'>, ScreenSpec> = {
  home: { whole: HomeScreen },
  intro: { whole: IntroScreen },
  info: { whole: InfoScreen },
  about: { whole: AboutScreen },
  privacy: { whole: PrivacyScreen },
  nominations: { whole: NominationsScreen },
  bookmarks: { whole: BookmarksScreen },
  comparison: { whole: BookmarksScreen },
  results: { whole: ResultsScreen },
  elections: { whole: ElectionsScreen },
  constituencies: { whole: ConstituenciesScreen },
  questionsIntro: { whole: QuestionsIntroScreen },
  answerSaving: { whole: AnswerSavingPage },
  loading: { whole: Loading },
  loadError: { whole: LoadErrorScreen },
  notFound: { whole: NotFoundScreen },

  categoryIntro: {
    title: (ctx, flow) => {
      const id = flow.resolution?.intent.categoryId;
      return id ? ctx.dataRoot.getQuestionCategory(id).name : '';
    },
    hero: [CategoryHero],
    heading: [CategoryHeading],
    body: [CategoryInfo],
    actions: [
      [
        StepButtons,
        { props: { testIds: { next: 'voter-questions-category-start', skip: 'voter-questions-category-skip' } } }
      ]
    ],
    tinted: true
  },
  question: {
    title: (_, flow) => flow.question.question?.text ?? '',
    setup: [QuestionSetup],
    note: [[QuestionMatchesSoFar, { when: (ctx) => !!ctx.resultsPreview }]],
    hero: [QuestionHero],
    heading: [QuestionTitle],
    body: [QuestionBackground],
    actions: [QuestionImportance, QuestionAnswer, QuestionSteps],
    frame: { noteRole: 'none', noteClass: 'w-full max-w-xl' }
  },
  noQuestions: {
    title: (ctx) => ctx.t('error.noQuestions'),
    hero: [[EmojiHero, { props: { emoji: 'dynamic.error.heroEmoji' } }]],
    actions: [SuggestionButtons]
  },
  full: {
    title: (ctx) => ctx.t('dynamic.voterAppFull.title'),
    hero: [[EmojiHero, { props: { emoji: 'dynamic.maintenance.heroEmoji' } }]],
    body: [FullNotice]
  }
};
