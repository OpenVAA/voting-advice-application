import { ADMIN_NOMINATION_REVIEW_ADDRESS_PREFIX } from './invitationConstants';

/**
 * @file The rows the `e2e/base` dataset reserves for the Admin App's nomination-review spec, the names it searches the queue by, the subjects of the outcome mail and the data-testids it reads.
 *
 * The reserved rows are unconfirmed, as are their nominations, so nothing the spec writes is read by a voter; `CANDIDATE_NAME` alone is confirmed, for a name change, and its nomination stays unconfirmed.
 */

export { ADMIN_NOMINATION_REVIEW_ADDRESS_PREFIX };

/** A reserved candidate and its one nomination as the dataset seeds them. */
export interface ReviewCandidate {
  readonly key: ReviewCandidateKey;
  readonly externalId: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly confirmed: boolean;
  readonly nomination: {
    readonly externalId: string;
    readonly electionSymbol: string;
    /** The party the nomination asks for in `custom_data.requestedParentOrganization`, or `null`. */
    readonly requested: string | null;
    readonly constituency: string;
  };
}

/** The keys of the reserved candidates. */
export type ReviewCandidateKey = 'a' | 'b' | 'c' | 'd' | 'e' | 'name';

/** The name the reserved party carries and A and B request. */
export const REVIEW_PARTY_NAME = 'E2E Review Party';

/** The name C requests, which no party carries. */
export const REVIEW_NEW_PARTY_NAME = 'E2E Review Newparty';

/** The beginning of the name of every party the spec creates, the reserved one's included. */
export const REVIEW_NAME_PREFIX = 'E2E Review';

/** The search that finds D and E, and no other contestant. */
export const REVIEW_NOMINEE_SEARCH = 'Reviewed Nominee';

/** A search no task of the queue contains. */
export const NO_TASK_SEARCH = 'no-task-matches-this-zq';

/** The reserved party. */
export const REVIEW_PARTY = Object.freeze({ externalId: 'test-e2e-base-or-admin-review', name: REVIEW_PARTY_NAME });

/** The regional election every requesting nomination stands in. */
export const REGIONAL_ELECTION_NAME = '[el-reg] Regional Election';

function candidate(
  key: ReviewCandidateKey,
  lastName: string,
  nomination: { stub: string; symbol: string; requested?: string; constituency: string },
  confirmed = false
): ReviewCandidate {
  return Object.freeze({
    key,
    externalId: `test-e2e-base-ca-admin-review-${key}`,
    firstName: 'Reviewed',
    lastName,
    confirmed,
    nomination: Object.freeze({
      externalId: `test-e2e-base-nom-${nomination.stub}-ca-admin-review-${key}`,
      electionSymbol: nomination.symbol,
      requested: nomination.requested ?? null,
      constituency: nomination.constituency
    })
  });
}

/** Every reserved candidate, by key. */
export const REVIEW_CANDIDATES: Readonly<Record<ReviewCandidateKey, ReviewCandidate>> = Object.freeze({
  a: candidate('a', 'Requester Alpha', {
    stub: 'reg-n',
    symbol: '811',
    requested: REVIEW_PARTY_NAME,
    constituency: '[co-reg-n] Region North'
  }),
  b: candidate('b', 'Requester Bravo', {
    stub: 'reg-s',
    symbol: '812',
    requested: REVIEW_PARTY_NAME,
    constituency: '[co-reg-s] Region South'
  }),
  c: candidate('c', 'Requester Charlie', {
    stub: 'reg-n',
    symbol: '813',
    requested: REVIEW_NEW_PARTY_NAME,
    constituency: '[co-reg-n] Region North'
  }),
  d: candidate('d', 'Nominee Delta', { stub: 'reg-s', symbol: '814', constituency: '[co-reg-s] Region South' }),
  e: candidate('e', 'Nominee Echo', {
    stub: 'mun-ne',
    symbol: '815',
    constituency: '[co-mun-ne] Municipality North-East'
  }),
  name: candidate(
    'name',
    'Renamed Foxtrot',
    { stub: 'reg-n', symbol: '816', constituency: '[co-reg-n] Region North' },
    true
  )
});

/** The full name a reserved candidate is listed by. */
export function fullNameOf(key: ReviewCandidateKey): string {
  return `${REVIEW_CANDIDATES[key].firstName} ${REVIEW_CANDIDATES[key].lastName}`;
}

/** The subject of the outcome mail, per locale, after the app name. */
export const OUTCOME_MAIL_SUBJECT = Object.freeze({
  en: /: Your request was handled$/,
  fi: /: Pyyntösi on käsitelty$/
});

/** The locale each reserved candidate's editor has stored. */
export const EDITOR_LOCALES: Readonly<Record<ReviewCandidateKey, 'en' | 'fi'>> = Object.freeze({
  a: 'fi',
  b: 'en',
  c: 'en',
  d: 'en',
  e: 'en',
  name: 'en'
});

/** The data-testids of the Pending tasks page and the contestant's nominations page that the spec reads. */
export const QUEUE_TEST_IDS = Object.freeze({
  table: 'admin-pending-tasks-table',
  scrollRegion: 'admin-pending-tasks-scroll-region',
  row: 'admin-pending-tasks-row',
  subject: 'admin-pending-tasks-cell-subject',
  details: 'admin-pending-tasks-cell-details',
  acceptEffect: 'admin-pending-tasks-accept-effect',
  filterKind: 'admin-pending-tasks-filter-kind',
  searchInput: 'admin-pending-tasks-search-input',
  apply: 'admin-pending-tasks-filters-apply',
  noResult: 'admin-pending-tasks-no-result',
  readOnly: 'admin-pending-tasks-read-only',
  bulk: 'admin-pending-tasks-bulk',
  bulkCount: 'admin-pending-tasks-bulk-count',
  bulkAccept: 'admin-pending-tasks-bulk-accept',
  bulkReject: 'admin-pending-tasks-bulk-reject',
  bulkDialog: 'admin-pending-tasks-bulk-dialog',
  bulkCounts: 'admin-pending-tasks-bulk-counts',
  bulkReason: 'admin-pending-tasks-bulk-reason',
  bulkConfirm: 'admin-pending-tasks-bulk-confirm',
  result: 'admin-pending-tasks-result',
  resultHeading: 'admin-pending-tasks-result-heading',
  resultRow: 'admin-pending-tasks-result-row',
  resultDismiss: 'admin-pending-tasks-result-dismiss',
  resolve: 'admin-pending-tasks-row-resolve',
  rowConfirm: 'admin-pending-tasks-row-confirm',
  rowMerge: 'admin-pending-tasks-row-merge',
  rowDelete: 'admin-pending-tasks-row-delete',
  mergeDialog: 'admin-pending-tasks-row-merge-dialog',
  mergeParent: 'admin-pending-tasks-row-merge-parent',
  mergeConfirm: 'admin-pending-tasks-row-merge-confirm',
  deleteReason: 'admin-pending-tasks-row-delete-reason',
  resolveDialog: 'admin-pending-tasks-resolve',
  resolveMember: 'admin-pending-tasks-resolve-member',
  resolveParent: 'admin-pending-tasks-resolve-parent',
  resolveLink: 'admin-pending-tasks-resolve-link',
  resolveCreate: 'admin-pending-tasks-resolve-create',
  resolveReason: 'admin-pending-tasks-resolve-reason',
  resolveReject: 'admin-pending-tasks-resolve-reject',
  createParty: 'admin-create-party',
  createPartyName: 'admin-create-party-profile-name',
  createPartyImage: 'admin-create-party-profile-image-upload',
  createPartySubmit: 'admin-create-party-submit',
  nominations: 'contestant-nominations-list',
  nomination: 'contestant-nomination',
  notice: 'nomination-parent-notice',
  noticeReason: 'nomination-parent-notice-reason',
  noticeDismiss: 'nomination-parent-notice-dismiss',
  requestedParent: 'nomination-requested-parent'
});

/** The data-testids of the Nominations panel on the Admin App's contestant page, and of the page around it, that the spec reads. */
export const PANEL_TEST_IDS = Object.freeze({
  panel: 'admin-contestant-nominations',
  add: 'admin-nomination-add',
  edit: 'admin-nomination-edit',
  confirmAll: 'admin-contestant-nominations-confirm-all',
  confirmAllBody: 'admin-contestant-nominations-confirm-all-body',
  row: 'admin-contestant-nomination',
  rowActions: 'admin-contestant-nomination-actions',
  symbol: 'admin-contestant-nomination-symbol-value',
  symbolOpen: 'admin-contestant-nomination-symbol-open',
  status: 'admin-contestant-nomination-status',
  confirmed: 'admin-contestant-nomination-confirmed',
  symbolInput: 'admin-contestant-nomination-symbol-input',
  symbolSave: 'admin-contestant-nomination-symbol-save',
  confirm: 'admin-contestant-nomination-confirm',
  confirmPrompt: 'admin-contestant-nomination-confirm-prompt',
  confirmConfirm: 'admin-contestant-nomination-confirm-confirm',
  requested: 'admin-contestant-nomination-requested',
  pageStatus: 'admin-contestant-status',
  historyAction: 'admin-contestant-history-action'
});

/** The data-testids of the profile's name change request and of the queue's name-change row actions that the spec reads. */
export const NAME_TEST_IDS = Object.freeze({
  open: 'profile-name-request-open',
  dialog: 'profile-name-request-dialog',
  firstName: 'name-request-profile-first-name',
  lastName: 'name-request-profile-last-name',
  submit: 'profile-name-request-submit',
  pending: 'profile-name-request-pending',
  notice: 'profile-name-request-notice',
  reason: 'profile-name-request-reason',
  dismiss: 'profile-name-request-dismiss',
  approve: 'admin-pending-tasks-row-approve',
  approvePrompt: 'admin-pending-tasks-row-approve-prompt',
  approveConfirm: 'admin-pending-tasks-row-approve-confirm',
  reject: 'admin-pending-tasks-row-reject-name',
  rejectPrompt: 'admin-pending-tasks-row-reject-name-prompt',
  rejectReason: 'admin-pending-tasks-row-reject-name-reason',
  rejectConfirm: 'admin-pending-tasks-row-reject-name-confirm'
});

/** The names the confirmed candidate's editor asks for. */
export const REQUESTED_NAME = Object.freeze({ firstName: 'Revised', lastName: 'Renamed Golf' });

/** The keys of every reserved candidate, in the dataset's order. */
export const REVIEW_CANDIDATE_KEYS = Object.freeze(Object.keys(REVIEW_CANDIDATES) as Array<ReviewCandidateKey>);

/** The columns of a reserved candidate's nomination that the tests change, as the dataset seeds them. */
export function seededNominationOf(key: ReviewCandidateKey): Record<string, unknown> {
  const { electionSymbol, requested } = REVIEW_CANDIDATES[key].nomination;
  return {
    parent_nomination_id: null,
    confirmed: false,
    election_symbol: electionSymbol,
    custom_data: requested ? { requestedParentOrganization: requested } : null
  };
}
