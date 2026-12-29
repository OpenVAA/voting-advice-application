/**
 * The interpolation values that may be passed as the `params` argument of `t()` (`#lib/i18n/wrapper.ts`).
 */
export type TranslationsPayload = Partial<{
  consentDate: Date;
  constituency: string;
  constituencyGroup: string;
  electionDate: Date;
  expiryDate: Date;
  filters: string;
  maxFilesize: string;
  minPasswordLength: number;
  minQuestions: number;
  minutes: number;
  numActiveFilters: number;
  numCandidates: number;
  numCategories: number;
  numQuestions: number;
  numShown: number;
  numStatements: number;
  numTotal: number;
  numUnansweredQuestions: number;
  openVAA: string;
  option: string;
  organization: string;
  partiesTerm: string;
  organizationMatching: AppSettings['matching']['organizationMatching'];
  publisher: string;
  questionsLink: string;
  rating: number;
  ratingMax: number;
  score: string | number;
  seconds: number;
  sourceUrl: string;
  timeLeft: number;
  username: string;
  [key: string]: unknown;
}>;
