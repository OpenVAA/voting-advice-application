import type { EntityType } from '@openvaa/data';
import type { SelectionView } from './views';

/** A question the voter may answer. */
export type QuestionFact = {
  readonly id: string;
  readonly categoryId: string;
  readonly answered: boolean;
};

/** What the results have to show. */
export type ResultsFact = {
  /** The elections the voter chose. None where the only election is implied. */
  readonly chosen: ReadonlyArray<string>;
  /** The elections of the selection, once its data is read. */
  readonly elections: ReadonlyArray<{
    readonly id: string;
    /** Whether anyone is nominated in it. */
    readonly listed: boolean;
    /** The types of entity it has a list of, in the order shown. */
    readonly tabs: ReadonlyArray<EntityType>;
  }>;
};

/** Whether a step of the selection is still the voter's to take, was taken, or needs no choice. */
export type SelectionFact = 'needed' | 'chosen' | 'implied';

/**
 * What the address of a step of the selection does, as the shared order of the selection decides it from the elections on offer:
 * - `show`: the step is shown.
 * - `other`: the other step is chosen first.
 * - `done`: nothing is left to choose.
 */
export type StepFact = 'show' | 'other' | 'done';

/** The project's settings the controller reads. */
export type VoterSettings = {
  /** `projectClosed` */
  readonly closed: boolean;
  /** `frontPage.skipIntro` */
  readonly skipIntro: boolean;
  /** `answerSaving.prompt` is `beforeQuestions`. */
  readonly asksSavingBeforeQuestions: boolean;
  /** `questions.questionsIntro.show` */
  readonly showQuestionsIntro: boolean;
  /** `questions.categoryIntros.show` */
  readonly showCategoryIntros: boolean;
  /** `questions.categoryIntros.allowSkip` */
  readonly allowCategorySkip: boolean;
  /** `matching.minimumAnswers` */
  readonly minimumAnswers: number;
  /** The voter tools, as `resolveVoterTools` answers them. */
  readonly bookmarks: boolean;
  readonly comparison: boolean;
  /** `entities.showAllNominations` */
  readonly showAllNominations: boolean;
};

/**
 * The facts the Voter App's view controller decides from: a plain snapshot of the settings and of what the voter has done. It holds no data object and no address.
 *
 * Every member but the settings may be unread (`undefined`): the controller then decides as far as the others reach, and names the first it would have needed next as `pending`.
 */
export type VoterFacts = {
  readonly settings: VoterSettings;
  /** The selection of elections and constituencies, once the project's elections are read. */
  readonly selection?: {
    /** The step that comes first: the constituencies while `elections.startFromConstituencyGroup` names a group. */
    readonly first: SelectionView;
    readonly elections: SelectionFact;
    readonly constituencies: SelectionFact;
  };
  /** What the address of each step of the selection does. Read by the step's own load, which knows the elections on offer. */
  readonly steps?: { readonly [K in SelectionView]?: StepFact };
  /** Whether the project took this visit. Asked when the voter first needs the questions or the nominations. */
  readonly visit?: 'admitted' | 'full';
  /** Whether the questions and nominations of the selection were read. */
  readonly data?: 'ready' | 'error';
  /** Whether the voter has said where their answers are kept. */
  readonly savingChosen?: boolean;
  readonly questions?: {
    /** Every opinion question of the selection. */
    readonly all: ReadonlyArray<QuestionFact>;
    /** Those of the categories the voter chose, in the order of answering, a block for each category. */
    readonly blocks: ReadonlyArray<ReadonlyArray<QuestionFact>>;
    /** How many categories the voter has chosen. */
    readonly chosenCategories: number;
  };
  /** What the results have to show. */
  readonly results?: ResultsFact;
  /** Whether the voter's answers are enough for matches in every chosen election. */
  readonly resultsAvailable?: boolean;
  /** How many candidates and parties the voter has saved. */
  readonly bookmarkCount?: number;
};

/** How many answers the results need: the setting, or every question when there are fewer. */
export function answersNeeded({ settings, questions }: VoterFacts): number {
  return Math.min(questions?.all.length ?? 0, settings.minimumAnswers);
}
