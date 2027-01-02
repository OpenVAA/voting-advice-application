/**
 * The Voter App's views and their conditions in words, for a program that drives the app.
 */

import type { ConditionId, VoterView } from './views';

export const VIEW_NOTES: Readonly<Record<VoterView, string>> = {
  home: 'The front page.',
  intro: 'How the app works, before the voter starts.',
  info: 'About the elections.',
  about: 'About the app and its publisher.',
  privacy: "How the voter's data is handled.",
  nominations: 'All candidates and parties, without matching.',
  elections: 'Choose the elections to get advice for.',
  constituencies: "Choose the voter's constituencies.",
  questionsIntro: 'What to expect of the questions, with a choice of question categories where the project offers one.',
  categoryIntro: 'The introduction of one question category.',
  question: 'One question to answer, with its background information.',
  results: "The candidates and parties, ordered by how well they match the voter's answers once there are enough.",
  bookmarks: 'The candidates and parties the voter has saved.',
  comparison: 'The saved candidates and parties side by side.',
  maintenance: 'The project is closed for voters.',
  full: 'The project takes no more visits now.',
  loadError: 'The questions and nominations could not be read.',
  answerSaving: 'Choose where the answers are kept.',
  noQuestions: 'The selection has no questions to answer.',
  notFound: 'The address names something that does not exist.'
};

export const CONDITION_NOTES: Readonly<Record<ConditionId, string>> = {
  projectOpen: 'The project is open for voters.',
  bookmarksOn: 'The project lets voters save candidates and parties.',
  comparisonOn: 'The project lets voters compare the saved.',
  nominationsOn: 'The project lists all nominations.',
  stepInOrder: 'The other step of the selection is taken first.',
  choiceLeft: 'There is something to choose in this step of the selection.',
  electionsSettled: 'The elections are chosen, or there is only one choice.',
  constituenciesSettled: 'The constituencies are chosen, or there is only one choice.',
  visitAdmitted: 'The project admits the visit.',
  dataReady: 'The questions and nominations of the selection are read.',
  hasQuestions: 'The selection has questions.',
  savingDecided: 'The voter has chosen where the answers are kept.',
  introShown: "The project shows the questions' introduction.",
  categoryIntrosShown: 'The project shows the introductions of the categories.',
  questionKnown: 'The question exists.',
  addressKnown: 'Every part of the address is known.',
  questionChosen: 'The question is in a category the voter chose.',
  categoriesChosen: 'Enough categories are chosen to reach the results.'
};

/** What a condition that was not met asks. */
export function explain(condition: ConditionId): string {
  return CONDITION_NOTES[condition];
}
