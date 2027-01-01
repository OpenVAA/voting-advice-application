import type { DynamicSettings } from './dynamicSettings.type';

/**
 * What the voter can do in the Voter App besides answering the questions on their pages.
 */
export interface VoterTools {
  /** Bookmark entities and see them as a list. */
  bookmarks: boolean;
  /** Compare the bookmarked entities. */
  comparison: boolean;
  /** Change answers on the results page. */
  editInResults: boolean;
  /** See the best matches above the questions while changing answers on the results page. */
  previewWhileEditing: boolean;
  /** Change answers among the opinions of an entity. */
  editInEntityDetails: boolean;
  /** Change answers in the comparison. */
  editInComparison: boolean;
  /** Pin questions to the top of a list. */
  pinning: boolean;
}

/**
 * The voter's tools the settings turn on. A tool that is part of another one is off while that one is.
 */
export function resolveVoterTools({
  answerEditing,
  bookmarks,
  questions
}: Pick<DynamicSettings, 'answerEditing' | 'bookmarks' | 'questions'>): VoterTools {
  const comparison = bookmarks.enabled && bookmarks.comparison;
  return {
    bookmarks: bookmarks.enabled,
    comparison,
    editInResults: answerEditing.inResults,
    previewWhileEditing: answerEditing.inResults && answerEditing.showResultsPreview,
    editInEntityDetails: answerEditing.inEntityDetails,
    editInComparison: comparison && answerEditing.inComparison,
    pinning: questions.allowPinning
  };
}
