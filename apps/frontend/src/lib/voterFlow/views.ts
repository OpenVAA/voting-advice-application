/**
 * The Voter App's macro states (views), the conditions (gates) each one depends on, and the view that resolves each condition.
 *
 * This table is the whole of the gating: no view checks a condition of its own.
 */

import { answersNeeded } from './facts';
import type { VoterFacts } from './facts';

/** A view the voter can ask for. */
export type OpenViewId =
  | 'home'
  | 'intro'
  | 'info'
  | 'about'
  | 'privacy'
  | 'nominations'
  | 'elections'
  | 'constituencies'
  | 'questionsIntro'
  | 'categoryIntro'
  | 'question'
  | 'results'
  | 'bookmarks'
  | 'comparison';

/** A view that is only shown in place of another, while a condition is unmet. */
export type GateViewId = 'maintenance' | 'full' | 'loading' | 'loadError' | 'answerSaving' | 'noQuestions' | 'notFound';

export type ViewId = OpenViewId | GateViewId;

/** What the voter wants to see. The address of the page says this and nothing else. */
export type Intent = {
  view: OpenViewId;
  questionId?: string;
  categoryId?: string;
  /** Within the results: the election whose list is asked for. */
  electionId?: string;
  /** Within the results: the entity type whose list is asked for. */
  tab?: ResultsTab;
  /** Within the results: the candidate or party whose details are open. */
  entity?: LinkedEntity;
};

export type ResultsTab = 'candidate' | 'organization' | 'alliance';

export type LinkedEntity = { type: ResultsTab | 'faction'; id: string; nominationId?: string };

export type GateId =
  | 'projectOpen'
  | 'baseReady'
  | 'electionsSettled'
  | 'constituenciesSettled'
  | 'visitAdmitted'
  | 'dataReady'
  | 'hasQuestions'
  | 'savingDecided'
  | 'categoriesChosen'
  | 'bookmarksOn'
  | 'comparisonOn'
  | 'nominationsOn';

export type Gate = {
  met: (facts: VoterFacts) => boolean;
  /** The view shown in place of the wanted one until the condition is met. The wanted view follows by itself. */
  view?: (facts: VoterFacts) => ViewId;
  /** For a condition the voter cannot meet: where the wanted view leads instead. */
  fallback?: Intent;
};

export const GATES: Record<GateId, Gate> = {
  projectOpen: { met: (f) => !f.settings.projectClosed, view: () => 'maintenance' },
  baseReady: { met: (f) => f.base === 'ready', view: () => 'loading' },
  electionsSettled: { met: (f) => f.selection.elections !== 'needed', view: () => 'elections' },
  constituenciesSettled: { met: (f) => f.selection.constituencies !== 'needed', view: () => 'constituencies' },
  visitAdmitted: { met: (f) => f.visit === 'admitted', view: (f) => (f.visit === 'full' ? 'full' : 'loading') },
  dataReady: { met: (f) => f.data === 'ready', view: (f) => (f.data === 'error' ? 'loadError' : 'loading') },
  hasQuestions: { met: (f) => f.questions.all.length > 0, view: () => 'noQuestions' },
  savingDecided: {
    met: (f) => f.settings.answerSavingPrompt !== 'beforeQuestions' || f.answerSavingChosen,
    view: () => 'answerSaving'
  },
  categoriesChosen: {
    // Only the questions intro lets the voter choose, so without it the condition could never be met.
    met: (f) =>
      !f.settings.showQuestionsIntro ||
      !f.settings.allowCategorySelection ||
      (f.questions.selected.length > 0 && f.questions.selected.length >= answersNeeded(f)),
    view: () => 'questionsIntro'
  },
  bookmarksOn: { met: (f) => f.settings.bookmarks, fallback: { view: 'results' } },
  comparisonOn: { met: (f) => f.settings.comparison, fallback: { view: 'results' } },
  nominationsOn: { met: (f) => f.settings.showAllNominations, fallback: { view: 'home' } }
};

/** The two steps of the selection, in the project's order. */
function selection(facts: VoterFacts): Array<GateId> {
  return facts.settings.selectionOrder === 'electionsFirst'
    ? ['baseReady', 'electionsSettled', 'constituenciesSettled']
    : ['baseReady', 'constituenciesSettled', 'electionsSettled'];
}

/** What every view that needs the questions or the nominations of the selection depends on. */
function located(facts: VoterFacts): Array<GateId> {
  return [...selection(facts), 'visitAdmitted', 'dataReady'];
}

function answering(facts: VoterFacts): Array<GateId> {
  return [...located(facts), 'hasQuestions', 'savingDecided'];
}

/** The conditions of each view, in the order they are asked. `projectOpen` comes before them all. */
export const VIEW_GATES: Record<OpenViewId, (facts: VoterFacts) => Array<GateId>> = {
  home: () => [],
  intro: () => [],
  info: () => [],
  about: () => [],
  privacy: () => [],
  nominations: () => ['nominationsOn'],
  // The second step of the selection waits for the first.
  elections: (f) => [
    'baseReady',
    ...(f.settings.selectionOrder === 'constituenciesFirst' ? ['constituenciesSettled' as const] : [])
  ],
  constituencies: (f) => [
    'baseReady',
    ...(f.settings.selectionOrder === 'electionsFirst' ? ['electionsSettled' as const] : [])
  ],
  questionsIntro: answering,
  categoryIntro: (f) => [...answering(f), 'categoriesChosen'],
  question: (f) => [...answering(f), 'categoriesChosen'],
  results: located,
  bookmarks: (f) => ['bookmarksOn', ...located(f)],
  comparison: (f) => ['bookmarksOn', 'comparisonOn', ...located(f)]
};

/** What each view is for, in words, for a guide of the app. */
export const VIEW_NOTES: Record<ViewId, string> = {
  home: 'The front page.',
  intro: 'How the app works, before the voter starts.',
  info: 'About the elections.',
  about: 'About the app and its publisher.',
  privacy: "How the voter's data is handled, and where their answers are kept.",
  nominations: 'All candidates and parties, without matching.',
  elections: 'Choose the elections to get advice for.',
  constituencies: "Choose the voter's constituencies.",
  questionsIntro:
    'Before the questions: what to expect, and a choice of question categories where the project offers one.',
  categoryIntro: 'The introduction of one question category.',
  question: 'One question to answer, with its background information.',
  results: "The candidates and parties that match the voter's answers.",
  bookmarks: 'The candidates and parties the voter has saved.',
  comparison: 'The saved candidates and parties side by side.',
  maintenance: 'The project is closed for voters.',
  full: 'The project takes no more visits now.',
  loading: 'Data is being read.',
  loadError: 'The data could not be read.',
  answerSaving: 'Choose whether the answers are kept on the device.',
  noQuestions: 'The selection has no questions to answer.',
  notFound: 'The address names something that does not exist.'
};

/** What each condition asks, in words, for a guide of the app. */
export const GATE_NOTES: Record<GateId, string> = {
  projectOpen: 'the project is open for voters',
  baseReady: "the project's elections are read",
  electionsSettled: 'the elections are chosen, or there is only one choice',
  constituenciesSettled: 'the constituencies are chosen, or there is only one choice',
  visitAdmitted: 'the project admits the visit',
  dataReady: 'the questions and nominations of the selection are read',
  hasQuestions: 'the selection has questions',
  savingDecided: 'the voter has chosen where their answers are kept, where the project asks',
  categoriesChosen: 'enough question categories are chosen to reach the results',
  bookmarksOn: 'the project offers saving candidates',
  comparisonOn: 'the project offers comparing saved candidates',
  nominationsOn: 'the project shows all nominations'
};
