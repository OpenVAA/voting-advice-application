/**
 * The wire contract of the contestant-admin Edge Function: the seven operations an admin of a project asks it for, how a request body is parsed, and the closed set of answers.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 *
 * A body is parsed strictly: every operation carries `operation` and `project_id`, every operation but `notify` also `entity_type`, uuids are lower-cased, and an optional field that is present with the wrong type or out of its bounds makes the whole body a bad request. Keys an operation does not read are ignored. The size of a page is never read from a request.
 */

import { isPlainObject, isUuid } from '../_shared/guards.ts';

/** The operations, in the order an admin meets them: the list, the account summary, the identifier reveal, the address change, the two link deliveries and the mailing of resolved requests' outcomes. */
export const CONTESTANT_ADMIN_OPERATIONS = [
  'list',
  'account',
  'reveal',
  'change-address',
  'send-link',
  'copy-link',
  'notify'
] as const;

/** An operation's name. */
export type ContestantAdminOperation = (typeof CONTESTANT_ADMIN_OPERATIONS)[number];

/** The entity types the function serves. */
export const CONTESTANT_ADMIN_ENTITY_TYPES = ['candidate', 'organization'] as const;

/** An entity type the function serves. */
export type ContestantAdminEntityType = (typeof CONTESTANT_ADMIN_ENTITY_TYPES)[number];

/** The account states the list can be filtered by: no account and no open invitation, an open invitation, an account that signs in by email, an account an identity provider made. */
export const ACCOUNT_STATES = ['none', 'invited', 'email', 'identity-provider'] as const;

/** An account state. */
export type AccountState = (typeof ACCOUNT_STATES)[number];

/** The rows of one list page. Set here, never taken from a request. */
export const PAGE_SIZE = 50;

/** The highest page a request may name; a higher one reads as this one. */
export const MAX_PAGE = 10000;

/** The most contestants one `notify` call claims and mails the notices of. A batch of more is mailed by calls repeated while the answer says `more`, so no call holds many sends. */
export const NOTICE_CLAIM_LIMIT = 25;

/** The longest search query, in characters, after trimming. */
export const QUERY_MAX_LENGTH = 200;

/** The longest address, in characters, after trimming. */
export const EMAIL_MAX_LENGTH = 254;

/** A locale as the application names one: a lower-case language code, optionally with an upper-case region. */
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;

/** What every request names: the project and the entity type. */
interface RequestBase {
  /** The project, lower-cased. */
  projectId: string;
  entityType: ContestantAdminEntityType;
}

/** The list's filters. An absent filter does not narrow the list. */
export interface ContestantListFilters {
  accountState?: AccountState;
  confirmed?: boolean;
  /** Only entities with a nomination in this election, lower-cased. */
  electionId?: string;
  /** Only entities with a nomination in this constituency, lower-cased. */
  constituencyId?: string;
}

/** A parsed `list` request. */
export interface ListRequest extends RequestBase {
  operation: 'list';
  /** The search text, trimmed, or null for none. */
  query: string | null;
  filters: ContestantListFilters;
  /** The page, from 1. */
  page: number;
  /** The locale names are sorted in, or null for the project's default. */
  locale: string | null;
}

/** A parsed `account` request: the support summary of an entity's accounts and invitations. */
export interface AccountRequest extends RequestBase {
  operation: 'account';
  /** The entity, lower-cased. */
  entityId: string;
  locale: string | null;
}

/** A parsed `reveal` request: the full identifier of one account of the entity. */
export interface RevealRequest extends RequestBase {
  operation: 'reveal';
  entityId: string;
  /** The account, lower-cased. */
  userId: string;
}

/** A parsed `change-address` request. */
export interface ChangeAddressRequest extends RequestBase {
  operation: 'change-address';
  entityId: string;
  userId: string;
  /** The new address, trimmed and lower-cased. */
  email: string;
}

/** A parsed `send-link` or `copy-link` request. Exactly one of `userId` and `invitationId` is set. */
export interface LinkRequest extends RequestBase {
  operation: 'send-link' | 'copy-link';
  entityId: string;
  /** The account a recovery link is for, or null. */
  userId: string | null;
  /** The open email invitation a sign-in link is for, or null. */
  invitationId: string | null;
}

/** A parsed `notify` request: mail the outcomes the caller's resolution batch recorded and no mail has carried yet. It names no entity type. */
export interface NotifyRequest {
  operation: 'notify';
  /** The project, lower-cased. */
  projectId: string;
  /** The resolution batch, lower-cased. */
  batchId: string;
}

/** A parsed request, discriminated by `operation`. */
export type ContestantAdminRequest =
  ListRequest | AccountRequest | RevealRequest | ChangeAddressRequest | LinkRequest | NotifyRequest;

/** The one error a body can be refused with. */
export const BAD_REQUEST = 'bad-request';

/** The outcome of parsing a body: the typed request, or the fixed refusal. */
export type ParsedContestantAdminRequest =
  { ok: true; request: ContestantAdminRequest } | { ok: false; error: typeof BAD_REQUEST };

/** The reasons an operation refuses: the address is another account's, a placeholder, or a privileged account's; the invitation is open but not honoured while its way of registering is off or the Contestant App is closed; the address had a link within the minute; the account or invitation has no address a link can go to; the entity, account or invitation is not the project's. */
export const CONTESTANT_ADMIN_REFUSALS = [
  'in-use',
  'placeholder',
  'privileged',
  'suspended',
  'throttled',
  'no-address',
  'not-found'
] as const;

/** A refusal reason. */
export type ContestantAdminRefusal = (typeof CONTESTANT_ADMIN_REFUSALS)[number];

/** The fixed errors the function answers with, and their statuses. */
export const CONTESTANT_ADMIN_ERROR_STATUS = Object.freeze({
  'bad-request': 400,
  unauthenticated: 401,
  forbidden: 403,
  'method-not-allowed': 405,
  internal: 500
} as const);

/** A fixed error. */
export type ContestantAdminError = keyof typeof CONTESTANT_ADMIN_ERROR_STATUS;

/** Text by locale, as the database stores a localized name. */
export type LocalizedText = Record<string, string>;

/** One account of a list row. `email` is null for a placeholder address, `masked_identifier` when the account has no identifier. */
export interface ContestantListAccount {
  user_id: string;
  email: string | null;
  masked_identifier: string | null;
}

/** One nomination of a list row. */
export interface ContestantListNomination {
  election_id: string;
  election_symbol: string | null;
  /** The parent party's name for a candidate, the alliance's for a party. */
  parent_name: LocalizedText | null;
  constituency_name: LocalizedText | null;
  confirmed: boolean;
}

/** One row of the list. */
export interface ContestantListRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  name: LocalizedText | null;
  short_name: LocalizedText | null;
  confirmed: boolean;
  external_id: string | null;
  updated_at: string;
  account_state: AccountState;
  account_count: number;
  accounts: Array<ContestantListAccount>;
  nominations: Array<ContestantListNomination>;
}

/** The answer of `list`: one page of rows, the total over every page, and the elections and constituencies the filters offer. */
export interface ContestantListPage {
  total: number;
  rows: Array<ContestantListRow>;
  elections: Array<{ id: string; name: LocalizedText; sort_order: number | null }>;
  constituencies: Array<{ id: string; name: LocalizedText; election_ids: Array<string> }>;
}

/** One account in the support summary. */
export interface ContestantAccountDetail {
  user_id: string;
  email: string | null;
  email_confirmed: boolean;
  password_set: boolean;
  sign_in_method: 'email' | 'identity-provider';
  last_sign_in_at: string | null;
  preferred_locale: string | null;
  /** The identifier as the deployment masks it, or null when the account has no identifier. */
  masked_identifier: string | null;
  /** Whether the account holds a grant beyond editing contestants of this project; links and changes to it are refused. */
  privileged: boolean;
}

/** One invitation in the support summary. */
export interface ContestantInvitationDetail {
  id: string;
  kind: 'email' | 'code';
  email: string | null;
  state: 'open' | 'suspended' | 'claimed' | 'expired';
  created_at: string;
  expires_at: string | null;
}

/** One audit entry in the support summary: what was done, to which fields, when and by whom. */
export interface ContestantHistoryEntry {
  action: string;
  fields: Array<string>;
  created_at: string;
  actor_email: string | null;
}

/** The answer of `account`. */
export interface ContestantAccountSummary {
  accounts: Array<ContestantAccountDetail>;
  invitations: Array<ContestantInvitationDetail>;
  history: Array<ContestantHistoryEntry>;
}

/** The answer of `reveal`: the full identifier, or null when the account has none. */
export interface ContestantIdentifierReveal {
  value: string | null;
}

/** The answer of `change-address`: the address now set, whether a notice could not be mailed and whether the change could not be recorded in the audit log. The change stands either way. */
export interface ContestantAddressChange {
  email: string;
  noticeFailed: boolean;
  auditFailed: boolean;
}

/** The mail a link is: a recovery link for an account, a sign-in link for an invitation. */
export type ContestantLinkMail = 'recovery' | 'sign-in';

/** The answer of `send-link`. */
export interface ContestantLinkSent {
  mail: ContestantLinkMail;
}

/** The answer of `copy-link`: the link, given once and stored nowhere. */
export interface ContestantLinkCopy {
  mail: ContestantLinkMail;
  link: string;
}

/** The answer of `notify`: how many mails the transport accepted and how many it did not, and whether contestants of the batch remain unmailed, for another call. A mail that failed is not retried, and the resolution stands either way. */
export interface ContestantNotifyResult {
  mailed: number;
  failed: number;
  more: boolean;
}

/** The result of each operation. */
export interface ContestantAdminResults {
  list: ContestantListPage;
  account: ContestantAccountSummary;
  reveal: ContestantIdentifierReveal;
  'change-address': ContestantAddressChange;
  'send-link': ContestantLinkSent;
  'copy-link': ContestantLinkCopy;
  notify: ContestantNotifyResult;
}

/** An operation's answer with status 200: its result, or a refusal. */
export type ContestantAdminAnswer<TOperation extends ContestantAdminOperation = ContestantAdminOperation> =
  { ok: true; result: ContestantAdminResults[TOperation] } | { ok: false; refused: ContestantAdminRefusal };

/** The body of a fixed error. */
export interface ContestantAdminErrorBody {
  error: ContestantAdminError;
}

const REFUSED: ParsedContestantAdminRequest = Object.freeze({ ok: false, error: BAD_REQUEST });

/** The marker of an optional field that is present and malformed. */
const MALFORMED = Symbol('malformed');

/**
 * Parse a request body into one of the seven operations.
 *
 * @param body - The decoded JSON body, of any shape
 * @returns The typed request, or `{ ok: false, error: 'bad-request' }` when the body is not an object, names no known operation, carries no uuid as `project_id`, names an entity type other than candidate or organization for an operation that reads one, lacks a field its operation requires, or has a field of the wrong type or out of bounds
 */
export function parseContestantAdminRequest(body: unknown): ParsedContestantAdminRequest {
  const request = parseRequest(body);
  return request === null ? { ...REFUSED } : { ok: true, request };
}

function parseRequest(body: unknown): ContestantAdminRequest | null {
  if (!isPlainObject(body)) return null;
  const { operation } = body;
  if (!isUuid(body.project_id)) return null;

  if (operation === 'notify') {
    if (!isUuid(body.batch_id)) return null;
    return { operation, projectId: body.project_id.toLowerCase(), batchId: body.batch_id.toLowerCase() };
  }

  if (!isEntityType(body.entity_type)) return null;
  const base: RequestBase = { projectId: body.project_id.toLowerCase(), entityType: body.entity_type };

  if (operation === 'list') {
    const query = queryOf(body.query);
    const filters = filtersOf(body.filters);
    const page = pageOf(body.page);
    const locale = optional(body.locale, isLocale);
    if (query === MALFORMED || filters === null || page === null || locale === MALFORMED) return null;
    return { operation, ...base, query, filters, page, locale };
  }

  if (!isUuid(body.entity_id)) return null;
  const entityId = body.entity_id.toLowerCase();

  if (operation === 'account') {
    const locale = optional(body.locale, isLocale);
    if (locale === MALFORMED) return null;
    return { operation, ...base, entityId, locale };
  }

  if (operation === 'reveal') {
    if (!isUuid(body.user_id)) return null;
    return { operation, ...base, entityId, userId: body.user_id.toLowerCase() };
  }

  if (operation === 'change-address') {
    if (!isUuid(body.user_id)) return null;
    const email = emailOf(body.email);
    if (email === null) return null;
    return { operation, ...base, entityId, userId: body.user_id.toLowerCase(), email };
  }

  if (operation === 'send-link' || operation === 'copy-link') {
    const userId = optional(body.user_id, isUuid);
    const invitationId = optional(body.invitation_id, isUuid);
    if (userId === MALFORMED || invitationId === MALFORMED) return null;
    if ((userId === null) === (invitationId === null)) return null;
    return {
      operation,
      ...base,
      entityId,
      userId: userId?.toLowerCase() ?? null,
      invitationId: invitationId?.toLowerCase() ?? null
    };
  }

  return null;
}

/** The search text: trimmed, null when absent or empty, malformed when not a string or longer than {@link QUERY_MAX_LENGTH}. */
function queryOf(value: unknown): string | null | typeof MALFORMED {
  if (isAbsent(value)) return null;
  if (typeof value !== 'string') return MALFORMED;
  const trimmed = value.trim();
  if (trimmed.length > QUERY_MAX_LENGTH) return MALFORMED;
  return trimmed === '' ? null : trimmed;
}

/** The filters, or null when they or one of them is malformed. An absent or null filter is left out. */
function filtersOf(value: unknown): ContestantListFilters | null {
  if (isAbsent(value)) return {};
  if (!isPlainObject(value)) return null;
  const accountState = optional(value.account_state, isAccountState);
  const confirmed = isAbsent(value.confirmed)
    ? null
    : typeof value.confirmed === 'boolean'
      ? value.confirmed
      : MALFORMED;
  const electionId = optional(value.election_id, isUuid);
  const constituencyId = optional(value.constituency_id, isUuid);
  if (accountState === MALFORMED || confirmed === MALFORMED || electionId === MALFORMED || constituencyId === MALFORMED)
    return null;
  const filters: ContestantListFilters = {};
  if (accountState !== null) filters.accountState = accountState;
  if (confirmed !== null) filters.confirmed = confirmed;
  if (electionId !== null) filters.electionId = electionId.toLowerCase();
  if (constituencyId !== null) filters.constituencyId = constituencyId.toLowerCase();
  return filters;
}

/** The page: 1 when absent, at most {@link MAX_PAGE}, null when not an integer of at least 1. */
function pageOf(value: unknown): number | null {
  if (isAbsent(value)) return 1;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) return null;
  return Math.min(value, MAX_PAGE);
}

/** The address, trimmed and lower-cased, or null unless it has exactly one `@` with text on both sides, no whitespace and at most {@link EMAIL_MAX_LENGTH} characters. */
function emailOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length === 0 || email.length > EMAIL_MAX_LENGTH || /\s/.test(email)) return null;
  const parts = email.split('@');
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '') return null;
  return email;
}

/** An optional field: null when absent, the value when it is acceptable, and the malformed marker when it is present and is not. */
function optional<TValue extends string>(
  value: unknown,
  accepts: (candidate: unknown) => candidate is TValue
): TValue | null | typeof MALFORMED {
  if (isAbsent(value)) return null;
  return accepts(value) ? value : MALFORMED;
}

function isAbsent(value: unknown): value is undefined | null {
  return value === undefined || value === null;
}

function isEntityType(value: unknown): value is ContestantAdminEntityType {
  return typeof value === 'string' && (CONTESTANT_ADMIN_ENTITY_TYPES as ReadonlyArray<string>).includes(value);
}

function isAccountState(value: unknown): value is AccountState {
  return typeof value === 'string' && (ACCOUNT_STATES as ReadonlyArray<string>).includes(value);
}

function isLocale(value: unknown): value is string {
  return typeof value === 'string' && LOCALE_PATTERN.test(value);
}
