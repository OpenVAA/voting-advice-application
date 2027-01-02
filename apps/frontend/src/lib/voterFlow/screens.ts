/**
 * The screen of each view of the Voter App: the one table `VoterViewHost` draws from. The route files under `routes/(voters)` are the grammar of the address and hold no markup of a view.
 *
 * A screen is what is drawn for a view, and the frames it is drawn within, the outermost first. A frame is shared by the views that list it, and stays mounted when the voter moves between them.
 */

import { AnswerSavingPage } from '#lib/dynamic-components/answerSaving/index.ts';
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
import PrivacyScreen from './screens/PrivacyScreen.svelte';
import QuestionsFrame from './screens/QuestionsFrame.svelte';
import QuestionsIntroScreen from './screens/QuestionsIntroScreen.svelte';
import ResultsFrame from './screens/results/ResultsFrame.svelte';
import ResultsList from './screens/results/ResultsList.svelte';
import ResultsListsFrame from './screens/results/ResultsListsFrame.svelte';
import type { Component } from 'svelte';
import type { VoterView } from './views';

/** A screen or a frame. A frame takes the rest of the screen as its `children`; either may take the `data` of the address's loads. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- reason: a frame's or a screen's properties are its own; the host hands each the data of the address's loads, of which it takes what it declares
export type Screen = Component<any>;
export type Frame = Screen;

export type ScreenSpec = {
  /** The frames the view is drawn within, the outermost first. */
  readonly within?: ReadonlyArray<Frame>;
  /** What is drawn innermost. Left out when the innermost frame draws the view itself. */
  readonly screen?: Screen;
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
  question: { within: ANSWERING },
  notFound: { within: ANSWERING },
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
