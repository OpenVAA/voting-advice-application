/**
 * Persistent preferences that can be set by the user.
 */
export type UserPreferences = {
  /**
   * The voter's data collection consent and the date of giving or denying it, made in the voter app. Only the voter app reads or writes it.
   */
  dataCollection?: ConsentChoice;
  /**
   * The contestant's data collection consent and its date, made in the Contestant App. Only the Contestant App reads or writes it.
   */
  contestantConsent?: ConsentChoice;
  /**
   * The data collection consent of an Admin App user and its date, made in the Admin App. Only the Admin App reads or writes it.
   */
  adminConsent?: ConsentChoice;
  feedback: {
    status: FeedbackStatus;
    date: string;
  };
  survey: {
    status: FeedbackStatus;
    date: string;
  };
};

/**
 * A stored data collection consent and the date of giving or denying it.
 */
export type ConsentChoice = {
  consent: ConsentStatus;
  date: string;
};

/**
 * The member of `UserPreferences` that holds the consent choice of one app: the voter app `dataCollection`, the Contestant App `contestantConsent`, the Admin App `adminConsent`. No app reads another app's member.
 */
export type ConsentPreferenceKey = 'dataCollection' | 'contestantConsent' | 'adminConsent';

/**
 * The possible values for a user's data collection consent. The default status `indetermined` means the user has not yet made a decision.
 */
export type ConsentStatus = 'denied' | 'granted' | 'indetermined';

/**
 * The possible values for the status of asking for a user's feedback or filling out a survey.
 *
 * `dismissed` is persisted by `setFeedbackStatus('dismissed')` (when the user closes the feedback popup without responding) and read back / compared at the popup-countdown predicates — it must be representable here. Mirrors the global `UserFeedbackStatus`.
 */
export type FeedbackStatus = 'received' | 'dismissed' | 'indetermined';
