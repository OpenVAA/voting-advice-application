/**
 * Everything the Voter App keeps about its user in the browser: where each item is kept, and what removes it. The one place that decides both, so add an item here before keeping anything new.
 *
 * `voterDataState` keeps and clears the items that the voter can clear, and `storedVoterData` makes the handles of the others, except that `answerSavingState` keeps the choice and the time of the last change, and `#lib/support/supportDraft.ts` the support draft, under this key and the project's id. `chosenSelection` is kept by `#lib/voterFlow/selectionCookie.ts`. Not listed is the cookie that the server sets when it has counted a visit (`routes/api/voter-session`).
 */
export const VOTER_DATA = {
  answers: { key: 'VoterContext-answerStore', keptIn: 'chosen', clearedWith: 'answers' },
  questionWeights: { key: 'VoterContext-questionWeights', keptIn: 'chosen', clearedWith: 'answers' },
  pinnedQuestions: { key: 'VoterContext-pinnedQuestions', keptIn: 'chosen', clearedWith: 'answers' },
  deselectedCategories: { key: 'VoterContext-deselectedCategories', keptIn: 'chosen', clearedWith: 'answers' },
  firstQuestionId: { key: 'voterContext-firstQuestionId', keptIn: 'tab', clearedWith: 'answers' },
  resultsPreviewOpen: { key: 'voterContext-resultsPreviewOpen', keptIn: 'tab', clearedWith: 'answers' },
  pickedQuestionOrder: { keptIn: 'page', clearedWith: 'answers' },
  /** The filters set on the results, which can name answers to questions. */
  resultFilters: { keptIn: 'page', clearedWith: 'answers' },

  bookmarks: { key: 'VoterContext-bookmarks', keptIn: 'chosen', clearedWith: 'bookmarks' },
  /** The elections and constituencies chosen on this visit, in a cookie that the server reads too, so that no address carries them. */
  chosenSelection: { key: 'openvaa-voter-selection', keptIn: 'visitCookie', clearedWith: 'bookmarks' },
  /** The elections and constituencies the bookmarks and answers were made for. */
  selection: { key: 'VoterContext-selection', keptIn: 'chosen', clearedWith: 'bookmarks' },

  /** The choice itself. A choice not to save is also kept in the tab. It is forgotten when nothing is left that it applies to, unless the voter made it. */
  answerSavingChoice: { key: 'VoterContext-answerSaving', keptIn: 'device', clearedWith: 'never' },
  /** When the saved data last changed, for its expiry. Forgotten with the choice. */
  answersChangedAt: { key: 'VoterContext-answersChangedAt', keptIn: 'device', clearedWith: 'never' },
  /** The consent to usage data, and whether the feedback and survey prompts have been answered. */
  userPreferences: { key: 'appContext-userPreferences', keptIn: 'device', clearedWith: 'never' },
  hasVisited: { key: 'voterContext-hasVisited', keptIn: 'tab', clearedWith: 'never' },
  /** An unsent support request, one for each project. Removed when it is sent. */
  supportDraft: { key: 'openvaa:support-draft', keptIn: 'tab', clearedWith: 'never' },
  testCondition: { key: 'appContext-testCondition', keptIn: 'tab', clearedWith: 'never' },
  trackingId: { key: 'appContext-trackingId', keptIn: 'tab', clearedWith: 'never' },
  videoLoopPaused: { key: 'video-loopPaused', keptIn: 'tab', clearedWith: 'never' },
  videoViewerPreferences: { key: 'video-viewerPreferences', keptIn: 'device', clearedWith: 'never' }
} as const satisfies Record<string, VoterDataItem>;

export type VoterDataName = keyof typeof VOTER_DATA;

/** The items the voter can clear. */
export type ClearableVoterDataName = {
  [TName in VoterDataName]: (typeof VOTER_DATA)[TName]['clearedWith'] extends 'never' ? never : TName;
}[VoterDataName];

/** The items kept on the device or in the tab whatever the voter chooses. */
export type StoredVoterDataName = {
  [TName in VoterDataName]: (typeof VOTER_DATA)[TName]['keptIn'] extends 'device' | 'tab' ? TName : never;
}[VoterDataName];

export type VoterDataItem = {
  /** What the voter clears the item with. `never` is for preferences and for what the app needs to know of the visit. */
  clearedWith: 'answers' | 'bookmarks' | 'never';
} & (
  | {
      /** The storage key. */
      key: string;
      /** `chosen`: on the device or in the tab, as the voter's choice says. `tab`: until the tab is closed. `device`: until it is removed. `visitCookie`: in a cookie, until the browser is closed. */
      keptIn: 'chosen' | 'tab' | 'device' | 'visitCookie';
    }
  | {
      /** In memory, until the app is left or reloaded. */
      keptIn: 'page';
    }
);
