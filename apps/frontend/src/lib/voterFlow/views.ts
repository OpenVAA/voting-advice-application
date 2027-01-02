import type { EntityType } from '@openvaa/data';
import type { Route } from '#lib/routes/index.ts';

/** The views a voter can ask for, each with the route whose address asks for it. */
export const VIEW_ROUTES = {
  home: 'Home',
  intro: 'Intro',
  info: 'Info',
  about: 'About',
  privacy: 'Privacy',
  nominations: 'Nominations',
  elections: 'Elections',
  constituencies: 'Constituencies',
  questionsIntro: 'Questions',
  categoryIntro: 'QuestionCategory',
  question: 'Question',
  results: 'Results',
  bookmarks: 'Bookmarks',
  comparison: 'BookmarksCompare'
} as const satisfies Record<string, Route>;

/** A view the voter can ask for. */
export type AskableView = keyof typeof VIEW_ROUTES;

export const ASKABLE_VIEWS = Object.keys(VIEW_ROUTES) as Array<AskableView>;

/** A view shown only in place of another, while a condition of that one is unmet. */
export type InPlaceView = 'maintenance' | 'full' | 'loadError' | 'answerSaving' | 'noQuestions' | 'notFound';

export type VoterView = AskableView | InPlaceView;

/** The two steps of the selection. */
export const SELECTION_VIEWS = ['elections', 'constituencies'] as const satisfies ReadonlyArray<AskableView>;
export type SelectionView = (typeof SELECTION_VIEWS)[number];

/** The views that need the questions and nominations of the voter's selection. */
export const LOCATED_VIEWS = [
  'questionsIntro',
  'categoryIntro',
  'question',
  'results',
  'bookmarks',
  'comparison'
] as const satisfies ReadonlyArray<AskableView>;

/** The views in which the voter answers. */
export const ANSWERING_VIEWS = ['questionsIntro', 'categoryIntro', 'question'] as const satisfies ReadonlyArray<
  (typeof LOCATED_VIEWS)[number]
>;

/** What the voter wants to see. An address, a link and a program say this and nothing else. */
export type Intent = {
  readonly view: AskableView;
  /** The question of the `question` view. Left out, it is the first one. */
  readonly questionId?: string;
  /** The category of the `categoryIntro` view. */
  readonly categoryId?: string;
  /** The election of the `results` view whose lists are asked for. Left out, it is the only one with a list. */
  readonly electionId?: string;
  /** The list of the `results` view, by the type of its entities. Left out, it is the election's first. */
  readonly tab?: EntityType;
  /** The candidate or party whose details are open over the `results` view. */
  readonly entity?: { readonly type: EntityType; readonly id: string };
  /**
   * What is wrong with the address of the `results` view:
   * - `details`: it names half of a candidate or party, a type without an id or an id without a type.
   * - `segment`: it ends in a segment that is no list and no type.
   */
  readonly malformed?: 'details' | 'segment';
};

/**
 * The conditions of the views.
 *
 * - `projectOpen`: the project is open for voters.
 * - `bookmarksOn`, `comparisonOn`, `nominationsOn`: the project offers the tool or the list.
 * - `stepInOrder`: the other step of the selection is not to be chosen first.
 * - `choiceLeft`: the step of the selection has something to choose.
 * - `electionsSettled`, `constituenciesSettled`: chosen, or there is only one choice.
 * - `visitAdmitted`: the project admits the visit.
 * - `dataReady`: the questions and nominations of the selection are read.
 * - `hasQuestions`: the selection has questions to answer.
 * - `savingDecided`: the voter has said where their answers are kept, where the project asks before the questions.
 * - `introShown`, `categoryIntrosShown`: the project shows the introduction.
 * - `questionKnown`: the question exists.
 * - `addressKnown`: every segment of the address is read.
 * - `questionChosen`: the question is in the categories the voter chose.
 * - `categoriesChosen`: enough categories are chosen to reach the results. Closes the step from the questions' introduction.
 */
export type ConditionId =
  | 'projectOpen'
  | 'bookmarksOn'
  | 'comparisonOn'
  | 'nominationsOn'
  | 'stepInOrder'
  | 'choiceLeft'
  | 'electionsSettled'
  | 'constituenciesSettled'
  | 'visitAdmitted'
  | 'dataReady'
  | 'hasQuestions'
  | 'savingDecided'
  | 'introShown'
  | 'categoryIntrosShown'
  | 'questionKnown'
  | 'addressKnown'
  | 'questionChosen'
  | 'categoriesChosen';

export function isSelectionView(view: AskableView): view is SelectionView {
  return (SELECTION_VIEWS as ReadonlyArray<AskableView>).includes(view);
}

export function isLocatedView(view: AskableView): view is (typeof LOCATED_VIEWS)[number] {
  return (LOCATED_VIEWS as ReadonlyArray<AskableView>).includes(view);
}

export function isAnsweringView(view: AskableView): view is (typeof ANSWERING_VIEWS)[number] {
  return (ANSWERING_VIEWS as ReadonlyArray<AskableView>).includes(view);
}
