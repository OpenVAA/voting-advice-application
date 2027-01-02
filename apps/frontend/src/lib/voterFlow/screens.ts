/**
 * The screen of each view of the Voter App: the one table `VoterViewHost` draws from. The route files under `routes/(voters)` are the grammar of the address and hold no markup of a view.
 *
 * A screen is what is drawn for a view, and the frames it is drawn within, the outermost first. A frame is shared by the views that list it, and stays mounted when the voter moves between them.
 */

import { AnswerSavingPage } from '#lib/dynamic-components/answerSaving/index.ts';
import QuestionAnswer from './parts/question/QuestionAnswer.svelte';
import QuestionBackground from './parts/question/QuestionBackground.svelte';
import QuestionHero from './parts/question/QuestionHero.svelte';
import QuestionImportance from './parts/question/QuestionImportance.svelte';
import QuestionMatchesSoFar from './parts/question/QuestionMatchesSoFar.svelte';
import QuestionSetup from './parts/question/QuestionSetup.svelte';
import QuestionSteps from './parts/question/QuestionSteps.svelte';
import QuestionTitle from './parts/question/QuestionTitle.svelte';
import AboutScreen from './screens/AboutScreen.svelte';
import BookmarksFrame from './screens/bookmarks/BookmarksFrame.svelte';
import CategoryIntroScreen from './screens/CategoryIntroScreen.svelte';
import ConstituenciesScreen from './screens/ConstituenciesScreen.svelte';
import ElectionsScreen from './screens/ElectionsScreen.svelte';
import FullScreen from './screens/FullScreen.svelte';
import HomeScreen from './screens/HomeScreen.svelte';
import InfoScreen from './screens/InfoScreen.svelte';
import IntroScreen from './screens/IntroScreen.svelte';
import LoadErrorScreen from './screens/LoadErrorScreen.svelte';
import MaintenanceScreen from './screens/MaintenanceScreen.svelte';
import NominationsData from './screens/NominationsData.svelte';
import NominationsScreen from './screens/NominationsScreen.svelte';
import NoQuestionsScreen from './screens/NoQuestionsScreen.svelte';
import NotFoundScreen from './screens/NotFoundScreen.svelte';
import PrivacyScreen from './screens/PrivacyScreen.svelte';
import QuestionsFrame from './screens/QuestionsFrame.svelte';
import QuestionsIntroScreen from './screens/QuestionsIntroScreen.svelte';
import ResultsFrame from './screens/results/ResultsFrame.svelte';
import ResultsList from './screens/results/ResultsList.svelte';
import ResultsListsFrame from './screens/results/ResultsListsFrame.svelte';
import type { Component } from 'svelte';
import type { MainContentProps } from '#layouts/main/index.ts';
import type { VoterContext } from '#lib/contexts/voter/index.ts';
import type { VoterView } from './views';

/** A screen or a frame. A frame takes the rest of the screen as its `children`; either may take the `data` of the address's loads. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- reason: a frame's or a screen's properties are its own; the host hands each the data of the address's loads, of which it takes what it declares
export type Screen = Component<any>;
export type Frame = Screen;

/** A part of a screen: a component that takes no properties, or one with the condition under which it is shown. */
export type Part = Component | { readonly part: Component; readonly when: (ctx: VoterContext) => boolean };

/** A screen as the parts that go into each place of the page. */
export type ScreenParts = {
  readonly title: (ctx: VoterContext) => string;
  /** Parts with no place on the page: what the view does to the app around it. */
  readonly setup?: ReadonlyArray<Part>;
  readonly note?: ReadonlyArray<Part>;
  readonly hero?: ReadonlyArray<Part>;
  readonly heading?: ReadonlyArray<Part>;
  readonly body?: ReadonlyArray<Part>;
  readonly actions?: ReadonlyArray<Part>;
  /** Further properties of the page. */
  readonly page?: Pick<MainContentProps, 'noteRole' | 'noteClass'>;
};

export type ScreenSpec = {
  /** The frames the view is drawn within, the outermost first. */
  readonly within?: ReadonlyArray<Frame>;
  /** What is drawn innermost, as one component. Left out when the innermost frame draws the view itself. */
  readonly screen?: Screen;
  /** What is drawn innermost, as parts. */
  readonly parts?: ScreenParts;
  /** Whether the view is drawn without the app's frame: no header, no menu. */
  readonly bare?: boolean;
};

const ANSWERING: ReadonlyArray<Frame> = [QuestionsFrame];
const BOOKMARKS: ReadonlyArray<Frame> = [BookmarksFrame];

export const SCREENS: Readonly<Record<VoterView, ScreenSpec>> = {
  home: { screen: HomeScreen },
  intro: { screen: IntroScreen },
  info: { screen: InfoScreen },
  about: { screen: AboutScreen },
  privacy: { screen: PrivacyScreen },
  elections: { screen: ElectionsScreen },
  constituencies: { screen: ConstituenciesScreen },
  nominations: { within: [NominationsData], screen: NominationsScreen },
  questionsIntro: { within: ANSWERING, screen: QuestionsIntroScreen },
  categoryIntro: { within: ANSWERING, screen: CategoryIntroScreen },
  // The questions' frame draws the question, and answers an address that names none the project has.
  question: {
    within: ANSWERING,
    parts: {
      title: ({ flow }) => flow.question.question?.text ?? '',
      setup: [QuestionSetup],
      note: [{ part: QuestionMatchesSoFar, when: (ctx) => !!ctx.resultsPreview }],
      hero: [QuestionHero],
      heading: [QuestionTitle],
      body: [QuestionBackground],
      actions: [
        { part: QuestionImportance, when: (ctx) => ctx.questionWeights.enabled },
        QuestionAnswer,
        QuestionSteps
      ],
      page: { noteRole: 'none', noteClass: 'w-full max-w-xl' }
    }
  },
  notFound: { within: ANSWERING, screen: NotFoundScreen },
  answerSaving: { within: ANSWERING, screen: AnswerSavingPage },
  noQuestions: { within: ANSWERING, screen: NoQuestionsScreen },
  results: { within: [ResultsFrame, ResultsListsFrame], screen: ResultsList },
  // The bookmarks' frame draws the list and the comparison.
  bookmarks: { within: BOOKMARKS },
  comparison: { within: BOOKMARKS },
  full: { screen: FullScreen },
  loadError: { screen: LoadErrorScreen },
  maintenance: { screen: MaintenanceScreen, bare: true }
};
