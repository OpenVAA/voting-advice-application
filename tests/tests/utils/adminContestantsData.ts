import { ADMIN_CONTESTANTS_ADDRESS_PREFIX } from './invitationConstants';

/**
 * The rows the `e2e/base` dataset reserves for the Admin App's contestant-management tests, as the suite names them, and the persona values those tests use.
 *
 * Five candidates and one organization, each seeded unconfirmed with unconfirmed nominations (or none), so no voter ever reads them. The values are literals that repeat `packages/dev-seed/src/templates/e2e/base.ts`, so that a change to the template cannot make this module throw at import: a drifted external id fails a state step by name, and a drifted name or symbol fails the `dataset:` test that reads it.
 *
 * SECURITY: the addresses are local, E2E-only addresses on the `test.openvaa.local` domain, and the identifier is a synthetic personal identity code, never a real person's.
 *
 * Plain module, no Playwright import.
 */

export { ADMIN_CONTESTANTS_ADDRESS_PREFIX };

/** A reserved nomination: its `external_id` and the election symbol it is seeded with. */
export interface ReservedNomination {
  readonly externalId: string;
  readonly electionSymbol: string;
}

/** A reserved candidate as the dataset seeds it. */
export interface ReservedCandidate {
  readonly externalId: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly nominations: ReadonlyArray<ReservedNomination>;
}

/** A reserved organization as the dataset seeds it. */
export interface ReservedOrganization {
  readonly externalId: string;
  readonly name: string;
  readonly shortName: string;
  readonly nominations: ReadonlyArray<ReservedNomination>;
}

/** Nominated in both elections: in EL-Reg / CO-Reg-N under OR-AA's nomination, in EL-Mun / CO-Mun-NE under no parent. */
export const CANDIDATE_A: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-a',
  firstName: 'Listed',
  lastName: 'Contestant Alpha',
  nominations: Object.freeze([
    { externalId: 'test-e2e-base-nom-reg-n-ca-admin-contestants-a', electionSymbol: '801' },
    { externalId: 'test-e2e-base-nom-mun-ne-ca-admin-contestants-a', electionSymbol: '802' }
  ])
});

/** Nominated twice in EL-Mun, in CO-Mun-NE and CO-Mun-NW. */
export const CANDIDATE_B: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-b',
  firstName: 'Listed',
  lastName: 'Contestant Bravo',
  nominations: Object.freeze([
    { externalId: 'test-e2e-base-nom-mun-ne-ca-admin-contestants-b', electionSymbol: '803' },
    { externalId: 'test-e2e-base-nom-mun-nw-ca-admin-contestants-b', electionSymbol: '804' }
  ])
});

/** An external id and no nomination. */
export const CANDIDATE_C: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-c',
  firstName: 'Listed',
  lastName: 'Contestant Charlie',
  nominations: Object.freeze([])
});

/** The candidate whose account the tests fix; nominated once in EL-Reg / CO-Reg-S, so its editor has question pages. */
export const CANDIDATE_FIX: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-fix',
  firstName: 'Fixable',
  lastName: 'Contestant Delta',
  nominations: Object.freeze([
    { externalId: 'test-e2e-base-nom-reg-s-ca-admin-contestants-fix', electionSymbol: '805' }
  ])
});

/** The candidate an identity-provider account edits; no nomination. */
export const CANDIDATE_IDP: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-idp',
  firstName: 'Banked',
  lastName: 'Contestant Echo',
  nominations: Object.freeze([])
});

/** Nominated in EL-Reg / CO-Reg-N under AL-A's nomination. */
export const ORGANIZATION: ReservedOrganization = Object.freeze({
  externalId: 'test-e2e-base-or-admin-contestants',
  name: 'Admin Contestants Party',
  shortName: 'ACP',
  nominations: Object.freeze([{ externalId: 'test-e2e-base-nom-reg-n-or-admin-contestants', electionSymbol: '806' }])
});

/** Every reserved candidate, in the dataset's order. */
export const RESERVED_CANDIDATES: ReadonlyArray<ReservedCandidate> = Object.freeze([
  CANDIDATE_A,
  CANDIDATE_B,
  CANDIDATE_C,
  CANDIDATE_FIX,
  CANDIDATE_IDP
]);

/** Every reserved nomination, candidates' first. */
export const RESERVED_NOMINATIONS: ReadonlyArray<ReservedNomination> = Object.freeze([
  ...RESERVED_CANDIDATES.flatMap((candidate) => candidate.nominations),
  ...ORGANIZATION.nominations
]);

/** The identifier the identity-provider account is matched on: a synthetic Finnish personal identity code. */
export const IDENTITY_MATCH_VALUE = '010190-123X';

/** How the Admin App shows {@link IDENTITY_MATCH_VALUE} under the default mask: the first seven characters, the mask, the last one. */
export const IDENTITY_MATCH_VALUE_MASKED = '010190-***X';

/** The provider keyword the identity-provider account carries, one `identity-callback` accepts. */
export const IDENTITY_PROVIDER = 'idura-ftn';

/** The claim the identity-provider account is matched on, as `identity-callback` records it. */
export const IDENTITY_MATCH_PROP = 'sub';

/** The placeholder address `identity-callback` creates an identity-provider account with: the match value at the placeholder domain. */
export const IDENTITY_PLACEHOLDER_EMAIL = `${IDENTITY_MATCH_VALUE}@bank-auth.placeholder`;

/** The project `seed.sql` creates on every stack, which is not the suite's project. */
export { TEST_PROJECT_ID as OTHER_PROJECT_ID } from './supabaseAdminClient';

/** The election names of the `e2e/base` dataset, which head the list's nomination columns and fill its election filter. */
export const ELECTION_NAMES = Object.freeze({
  regional: '[el-reg] Regional Election',
  municipal: '[el-mun] Municipal Election'
});

/** The party CA-Admin-Contestants-A is nominated under in the regional election. */
export const PARTY_AA_NAME = '[or-aa] Party AA';

/** The alliance the reserved organization is nominated under in the regional election. */
export const ALLIANCE_A_NAME = '[al-a] Alliance A';

/** The constituency of the reserved regional nominations of CA-Admin-Contestants-A and the organization. */
export const REGION_NORTH_NAME = '[co-reg-n] Region North';

/** The elections of the `e2e/base` dataset by external id, as the nomination editor's address names them. */
export const ELECTION_EXTERNAL_IDS = Object.freeze({
  regional: 'test-e2e-base-el-reg',
  municipal: 'test-e2e-base-el-mun'
});

/** The constituencies of the reserved nominations the act-as tests edit, by external id. */
export const CONSTITUENCY_EXTERNAL_IDS = Object.freeze({
  regionNorth: 'test-e2e-base-co-reg-n',
  regionSouth: 'test-e2e-base-co-reg-s',
  municipalityNorthEast: 'test-e2e-base-co-mun-ne'
});

/** The opinion question an admin acting as a reserved candidate answers: a five-point scale every reserved nomination's election asks. */
export const ACT_AS_OPINION_QUESTION = 'test-e2e-base-qu-opin-base-1-likert5';

/** The info question an admin acting as a reserved candidate answers on the profile: a long text, whose answer is saved as it is typed. */
export const ACT_AS_INFO_QUESTION = Object.freeze({
  externalId: 'test-e2e-base-qu-info-text-longText',
  label: /\[qu-info-text-longText\]/
});

/** A confirmed candidate of the `e2e/base` dataset that answers every info and opinion question, whose answers make a reserved candidate's preview open. */
export const FULLY_ANSWERED_CANDIDATE = 'test-e2e-base-ca-aa-1';

/** A search no contestant's name, symbol, address, identifier or external id contains. */
export const NO_MATCH_SEARCH = 'no-contestant-matches-this-zq';

/** The full name the list shows for a reserved candidate. */
export function fullNameOf(candidate: ReservedCandidate): string {
  return `${candidate.firstName} ${candidate.lastName}`;
}

/** The data-testids of the Admin App's contestant list, which only this spec and its fixture read. */
export const LIST_TEST_IDS = Object.freeze({
  tabs: 'admin-contestants-tabs',
  table: 'admin-contestants-table',
  scrollRegion: 'admin-contestants-scroll-region',
  row: 'admin-contestants-row',
  nominationHeader: 'admin-contestants-nomination-header',
  nominationCell: 'admin-contestants-nomination-cell',
  searchInput: 'admin-contestants-search-input',
  filterState: 'admin-contestants-filter-state',
  filterConfirmed: 'admin-contestants-filter-confirmed',
  filterElection: 'admin-contestants-filter-election',
  filterConstituency: 'admin-contestants-filter-constituency',
  filtersApply: 'admin-contestants-filters-apply',
  total: 'admin-contestants-total',
  empty: 'admin-contestants-empty',
  noResult: 'admin-contestants-no-result',
  outOfRange: 'admin-contestants-out-of-range',
  loadFailed: 'admin-contestants-load-failed',
  pager: 'admin-contestants-pager',
  previous: 'admin-contestants-previous',
  next: 'admin-contestants-next',
  status: 'admin-contestants-status',
  bulkAll: 'admin-contestants-bulk-all',
  bulkCount: 'admin-contestants-bulk-count',
  bulkMail: 'admin-contestants-bulk-mail',
  bulkAnnounce: 'admin-contestants-bulk-announce',
  bulkCodes: 'admin-contestants-bulk-codes',
  codesExisting: 'admin-codes-existing',
  codesConfirm: 'admin-codes-confirm',
  announceAudience: 'admin-announce-audience',
  announceConfirm: 'admin-announce-confirm'
});

/** A field column of the contestant list, whose cells carry `admin-contestants-cell-<column>`. */
export type ContestantFieldColumn = 'state' | 'confirmed' | 'email' | 'identifier' | 'externalId';

/** The test id of a field column's cells. */
export function fieldCellTestId(column: ContestantFieldColumn): string {
  return `admin-contestants-cell-${column}`;
}

/** The index of each served entity type's tab on the list, which the tab strip's own test ids name. */
export const LIST_TAB_INDEX = Object.freeze({ candidate: 0, organization: 1 });

/** The data-testids of the Admin App's contestant page, which only this spec and its fixture read. */
export const PAGE_TEST_IDS = Object.freeze({
  title: 'admin-contestant-title',
  openInContestantApp: 'admin-contestant-open-in-contestant-app',
  status: 'admin-contestant-status',
  announcer: 'admin-contestant-announcer',
  details: 'admin-contestant-details',
  fieldsForm: 'admin-contestant-fields-form',
  fieldsSave: 'admin-contestant-fields-save',
  fieldsStatus: 'admin-contestant-fields-status',
  fieldsChanged: 'admin-contestant-fields-changed',
  imageForm: 'admin-contestant-image-form',
  image: 'admin-contestant-image',
  imageInput: 'admin-contestant-image-input',
  imageUpload: 'admin-contestant-image-upload',
  confirmed: 'admin-contestant-confirmed',
  confirm: 'admin-contestant-confirm',
  confirmBody: 'admin-contestant-confirm-body',
  accounts: 'admin-contestant-accounts',
  account: 'admin-contestant-account',
  noAccounts: 'admin-contestant-no-accounts',
  reveal: 'admin-contestant-reveal',
  changeAddressInput: 'admin-contestant-change-address-input',
  changeAddress: 'admin-contestant-change-address',
  sendLink: 'admin-contestant-send-link',
  copyLink: 'admin-contestant-copy-link',
  removeSecondFactor: 'admin-contestant-remove-second-factor',
  detach: 'admin-contestant-detach',
  invitations: 'admin-contestant-invitations',
  invitation: 'admin-contestant-invitation',
  invitationEmail: 'admin-contestant-invitation-email',
  invitationState: 'admin-contestant-invitation-state',
  replaceInvitationInput: 'admin-contestant-replace-invitation-input',
  replaceInvitation: 'admin-contestant-replace-invitation',
  createInvitationInput: 'admin-contestant-create-invitation-input',
  createInvitation: 'admin-contestant-create-invitation',
  history: 'admin-contestant-history',
  historyEntry: 'admin-contestant-history-entry',
  historyActor: 'admin-contestant-history-actor'
});

/** A field of the contestant page's fields form, by the column it is saved to. */
export type ContestantPageFieldColumn = 'first_name' | 'last_name' | 'name' | 'short_name';

/** The test id of each field of the fields form: on a person name's input, on the container of a localized name's inputs. */
export const FIELD_TEST_IDS: Readonly<Record<ContestantPageFieldColumn, string>> = {
  first_name: 'admin-contestant-profile-first-name',
  last_name: 'admin-contestant-profile-last-name',
  name: 'admin-contestant-profile-name',
  short_name: 'admin-contestant-profile-short-name'
};

/** The test id of one account field on the contestant page. */
export type AccountField =
  'email' | 'email-confirmed' | 'password' | 'second-factor' | 'method' | 'last-sign-in' | 'locale' | 'identifier';

/** The test id of an account field's value. */
export function accountFieldTestId(field: AccountField): string {
  return `admin-contestant-account-${field}`;
}

/** An address at the placeholder domain no mail reaches, which no account may be changed to. */
export const PLACEHOLDER_DOMAIN_ADDRESS = 'someone@bank-auth.placeholder';

/** The subject of the notice an address change mails to the old and the new address. */
export const ADDRESS_CHANGE_NOTICE_SUBJECT = /Your sign-in address was changed/;
