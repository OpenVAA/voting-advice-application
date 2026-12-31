/**
 * The facts the Voter App's view controller decides from: a plain snapshot of the settings and of what the voter has done. It holds no data objects and no address, so every decision can be tested as a table.
 */

/** A question the voter may answer, in the order of answering. */
export type QuestionFact = {
  id: string;
  categoryId: string;
  answered: boolean;
};

/** Whether a step of the selection is still the voter's to take, was taken, or needs no choice. */
export type SelectionFact = 'needed' | 'chosen' | 'implied';

export type VoterFacts = {
  settings: {
    /** `projectClosed` */
    projectClosed: boolean;
    /** `frontPage.skipIntro` */
    skipIntro: boolean;
    /** Constituencies first when `elections.startFromConstituencyGroup` names a group. */
    selectionOrder: 'electionsFirst' | 'constituenciesFirst';
    /** `answerSaving.prompt` */
    answerSavingPrompt: 'beforeQuestions' | 'popup' | 'never';
    /** `questions.questionsIntro.show` */
    showQuestionsIntro: boolean;
    /** `questions.questionsIntro.allowCategorySelection` */
    allowCategorySelection: boolean;
    /** `questions.categoryIntros.show` */
    showCategoryIntros: boolean;
    /** `questions.categoryIntros.allowSkip` */
    allowCategorySkip: boolean;
    /** `matching.minimumAnswers` */
    minimumAnswers: number;
    /** The voter tools, resolved from `bookmarks.*`. */
    bookmarks: boolean;
    comparison: boolean;
    /** `entities.showAllNominations` */
    showAllNominations: boolean;
  };
  /** The project's elections and constituencies, which the selection is decided from. */
  base: 'loading' | 'ready';
  /** Whether the project took this visit. Asked when the voter first needs the questions or the nominations. */
  visit: 'pending' | 'admitted' | 'full';
  selection: {
    elections: SelectionFact;
    constituencies: SelectionFact;
  };
  /** The questions and nominations of the selection. */
  data: 'loading' | 'ready' | 'error';
  /** Whether the voter has said where their answers are kept. */
  answerSavingChosen: boolean;
  questions: {
    /** Every opinion question of the selection. */
    all: Array<QuestionFact>;
    /** Those in the categories the voter chose, in the order of answering. */
    selected: Array<QuestionFact>;
  };
  bookmarkCount: number;
  /**
   * The candidate or party the address names, against the voter's selection:
   * - `none`: the address names none.
   * - `checking`: not known yet.
   * - `present`: nominated in the selection.
   * - `placed`: nominated in the project, but not in the selection, or no selection is made yet.
   * - `missing`: nominated nowhere in the project.
   */
  linked: 'none' | 'checking' | 'present' | 'placed' | 'missing';
  /** The result lists of the selection: each election with nominations and its entity types, both in the order shown. */
  results: Array<{ electionId: string; tabs: Array<string> }>;
};

/** How many of the questions the voter has answered. */
export function answeredCount(facts: VoterFacts): number {
  return facts.questions.all.filter((q) => q.answered).length;
}

/** How many answers the results need: the setting, or every question when there are fewer. */
export function answersNeeded(facts: VoterFacts): number {
  return Math.min(facts.questions.all.length, facts.settings.minimumAnswers);
}

/** Whether there are enough answers for matches. */
export function hasEnoughAnswers(facts: VoterFacts): boolean {
  return facts.questions.all.length > 0 && answeredCount(facts) >= answersNeeded(facts);
}
