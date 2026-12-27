/**
 * The wire contract of the contestant-admin Edge Function: the operations an admin of a project asks it for, how a request body is parsed, and the closed set of answers.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 *
 * A body is parsed strictly: every operation carries `operation` and `project_id`, every operation but `notify` and those of a mailing also `entity_type`, uuids are lower-cased, and an optional field that is present with the wrong type or out of its bounds makes the whole body a bad request. Keys an operation does not read are ignored. The size of a page is never read from a request.
 */

import { isAbsent, isPlainObject, isUuid, MALFORMED, normalizedEmail, optional } from '../_shared/guards.ts';
import { isMailKind } from '../_shared/linkEligibility.ts';
import type { MailKind } from '../_shared/linkEligibility.ts';
import type { MassMailProblem } from '../_shared/massMail.ts';

/** The operations, in the order an admin meets them: the list, the ids of every match of a search, the account summary, the identifier reveal, the address change, the two link deliveries, the mailing of resolved requests' outcomes, the announcement to invited people, and the preview, the test copy and the start of a mass mail. */
export const CONTESTANT_ADMIN_OPERATIONS = [
  'list',
  'matches',
  'account',
  'reveal',
  'change-address',
  'send-link',
  'copy-link',
  'notify',
  'announce',
  'mailing-preview',
  'mailing-test',
  'mailing-start'
] as const;

/** An operation's name. */
export type ContestantAdminOperation = (typeof CONTESTANT_ADMIN_OPERATIONS)[number];

/** The entity types the function serves. */
export const CONTESTANT_ADMIN_ENTITY_TYPES = ['candidate', 'organization'] as const;

/** An entity type the function serves. */
export type ContestantAdminEntityType = (typeof CONTESTANT_ADMIN_ENTITY_TYPES)[number];

/** The account states the list can be filtered by: no account and no open invitation, an open invitation, an account that signs in by email, an account an identity provider made. */
export const CONTESTANT_ACCOUNT_STATES = ['none', 'invited', 'email', 'identity-provider'] as const;

/** An account state. */
export type ContestantAccountState = (typeof CONTESTANT_ACCOUNT_STATES)[number];

/** The times since the last sign-in the list can be filtered by: no account has signed in, the last one did within seven days, more than seven or more than thirty days ago. */
export const CONTESTANT_LAST_SIGN_INS = ['never', 'last-7-days', 'over-7-days', 'over-30-days'] as const;

/** A time since the last sign-in. */
export type ContestantLastSignIn = (typeof CONTESTANT_LAST_SIGN_INS)[number];

/** How far with the opinion questions the list can be filtered by: some of those asked are unanswered, or all of them. */
export const CONTESTANT_UNANSWERED = ['any', 'all'] as const;

/** How many of the opinion questions are unanswered. */
export type ContestantUnanswered = (typeof CONTESTANT_UNANSWERED)[number];

/** The rows of one list page. Set here, never taken from a request. */
export const PAGE_SIZE = 50;

/** The highest page a request may name; a higher one reads as this one. */
export const MAX_PAGE = 10000;

/** The most contestants one `notify` call claims and mails the notices of. A batch of more is mailed by calls repeated while the answer says `more`, so no call holds many sends. */
export const NOTICE_CLAIM_LIMIT = 25;

/** The most contestants one announcement names. */
export const MAX_ANNOUNCED = 5000;

/** The longest search query, in characters, after trimming. */
export const QUERY_MAX_LENGTH = 200;

/** A locale as the application names one: a lower-case language code, optionally with an upper-case region. */
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;

/** What every request names: the project and the entity type. */
interface RequestBase {
  /** The project, lower-cased. */
  projectId: string;
  entityType: ContestantAdminEntityType;
}

/** The list's filters, under the keys the list's SQL function reads. An absent filter does not narrow the list. */
export interface ContestantListFilters {
  account_state?: ContestantAccountState;
  last_sign_in?: ContestantLastSignIn;
  confirmed?: boolean;
  /** Whether the entity has any nomination. */
  nominated?: boolean;
  /** Whether information the Contestant App requires is missing. */
  required_info_missing?: boolean;
  unanswered?: ContestantUnanswered;
  /** Only entities with a nomination in this election, lower-cased. */
  election_id?: string;
  /** Only entities with a nomination in this constituency, lower-cased. */
  constituency_id?: string;
  /** Only candidates with a nomination under this organization, lower-cased. */
  organization_id?: string;
}

/** What a search of the list asks for. */
interface SearchRequest extends RequestBase {
  /** The search text, trimmed, or null for none. */
  query: string | null;
  filters: ContestantListFilters;
}

/** A parsed `list` request. */
export interface ListRequest extends SearchRequest {
  operation: 'list';
  /** The page, from 1. */
  page: number;
  /** The locale names are sorted in, or null for the project's default. */
  locale: string | null;
}

/** A parsed `matches` request: the ids of everyone a search of the list finds, on every page. */
export interface MatchesRequest extends SearchRequest {
  operation: 'matches';
}

/** A parsed `account` request: the support summary of an entity's accounts and invitations. */
export interface AccountRequest extends RequestBase {
  operation: 'account';
  /** The entity, lower-cased. */
  entityId: string;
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

/** What a link is for, with ids in lower case: an account, which gets the link asked for, a recovery link that sets a new password or a sign-in link; or an open email invitation, which can only get a sign-in link. */
export type LinkTarget =
  { kind: 'account'; userId: string; mail: MailKind } | { kind: 'invitation'; invitationId: string };

/** A parsed `send-link` or `copy-link` request. */
export interface LinkRequest extends RequestBase {
  operation: 'send-link' | 'copy-link';
  entityId: string;
  target: LinkTarget;
}

/** A parsed `notify` request: mail the outcomes the caller's resolution batch recorded and no mail has carried yet. It names no entity type. */
export interface NotifyRequest {
  operation: 'notify';
  /** The project, lower-cased. */
  projectId: string;
  /** The resolution batch, lower-cased. */
  batchId: string;
}

/** A parsed `announce` request: tell the invited people of the contestants named where to ask for a sign-in link. It starts a mailing whose id is the request's, so a call repeated with the same request id mails nobody twice. */
export interface AnnounceRequest extends RequestBase {
  operation: 'announce';
  /** The id the page gave the announcement, lower-cased. */
  requestId: string;
  /** The contestants, lower-cased and once each. */
  entityIds: Array<string>;
}

/** What the requests about a mailing name. */
interface MailingRequestBase {
  /** The project, lower-cased. */
  projectId: string;
  /** The mailing, a draft of the project, lower-cased. */
  mailingId: string;
}

/** A parsed `mailing-preview` request: whom the saved draft would go to now, and one recipient's copy of it. */
export interface MailingPreviewRequest extends MailingRequestBase {
  operation: 'mailing-preview';
  /** The recipient the copy is rendered for, by its place among the recipients, from 0. */
  recipient: number;
}

/** A parsed `mailing-test` request: mail the caller the recipient's copy of the saved draft. */
export interface MailingTestRequest extends MailingRequestBase {
  operation: 'mailing-test';
  recipient: number;
}

/** A parsed `mailing-start` request: send the draft to the recipients a preview counted. */
export interface MailingStartRequest extends MailingRequestBase {
  operation: 'mailing-start';
  /** The preview's `digest`. */
  digest: string;
  /** The preview's `updated_at`. */
  updatedAt: string;
  /** The preview's `recipients`: how many people the caller confirmed. */
  recipients: number;
}

/** A parsed request about a mailing. */
export type MailingRequest = MailingPreviewRequest | MailingTestRequest | MailingStartRequest;

/** A parsed request, discriminated by `operation`. */
export type ContestantAdminRequest =
  | ListRequest
  | MatchesRequest
  | AccountRequest
  | RevealRequest
  | ChangeAddressRequest
  | LinkRequest
  | NotifyRequest
  | AnnounceRequest
  | MailingRequest;

/** The one error a body can be refused with. */
export const BAD_REQUEST = 'bad-request';

/** The outcome of parsing a body: the typed request, or the fixed refusal. */
export type ParsedContestantAdminRequest =
  { ok: true; request: ContestantAdminRequest } | { ok: false; error: typeof BAD_REQUEST };

/** The reasons an operation refuses: the address is another account's, a placeholder, or a privileged account's; the invitation is open but not honoured while its way of registering is off or the Contestant App is closed; the address had a link within the minute; the account or invitation has no address a link can go to; the entity, account, invitation or draft is not the project's; the mailing's texts cannot be sent as they are; the texts or the recipients changed since the preview; nobody would get the mail; the mails do not fit in the daily limit of the project or of its account; the project is suspended or archived, so it mails nobody. */
export const CONTESTANT_ADMIN_REFUSALS = [
  'in-use',
  'placeholder',
  'privileged',
  'suspended',
  'throttled',
  'no-address',
  'not-found',
  'not-ready',
  'changed',
  'empty',
  'limit',
  'inactive'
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

/** The answer of `reveal`: the full identifier, or null when the account has none, and the personal identifiers its identity provider gave, by kind. */
export interface ContestantIdentifierReveal {
  value: string | null;
  personal_identifiers: Record<string, unknown>;
}

/** The answer of `change-address`: the address now set, whether a notice could not be mailed and whether the change could not be recorded in the audit log. The change stands either way. */
export interface ContestantAddressChange {
  email: string;
  notice_failed: boolean;
  audit_failed: boolean;
}

/** The answer of `send-link`. */
export interface ContestantLinkSent {
  mail: MailKind;
}

/** The answer of `copy-link`: the link, given once and stored nowhere. */
export interface ContestantLinkCopy {
  mail: MailKind;
  link: string;
}

/** The answer of `notify`: how many mails the transport accepted and how many it did not, and whether recipients remain unmailed, for another call. A mail that failed is not retried. */
export interface ContestantNotifyResult {
  mailed: number;
  failed: number;
  more: boolean;
}

/** The answer of `mailing-preview`. */
export interface MailingPreview {
  updated_at: string;
  /** Names the recipients; it changes when one of them does. */
  digest: string;
  /** The contestants of the group, and how many of them have no address to mail. */
  contestants: number;
  unreached: number;
  /** How many people get the mail, and how many do not because no language gives them a complete one. */
  recipients: number;
  incomplete: number;
  /** How many of the people have no account yet. */
  without_account: number;
  /** How many get the mail in each language. */
  locales: Record<string, number>;
  /** The daily limit that leaves less, the project's or its account's, and what is left of it now. */
  limit: number;
  left: number;
  /** Present when the limit is the account's, for all its projects together. */
  shared?: true;
  /** What keeps the texts from being sent. */
  text_problems: Array<MassMailProblem>;
  /** Everyone the mail goes to, those with no complete mail included, in their order. */
  people: Array<{ name: string; email: string }>;
  /** The copy of the recipient asked for, or null when there is none. */
  sample: { locale: string; subject: string; text: string; html: string } | null;
}

/** The answer of `mailing-test`: the address the copy was mailed to. */
export interface MailingTest {
  email: string;
}

/** The answer of `mailing-start` and of `announce`: how many people it is being sent to. */
export interface MailingStart {
  recipients: number;
}

/** The result of each operation. */
export interface ContestantAdminResults {
  /** The list's SQL function's JSON, passed through as it is; `contestantAdminResult.schema.ts` in `@openvaa/app-shared` gives its shape. */
  list: Record<string, unknown>;
  matches: { ids: Array<string> };
  /** The account summary's SQL function's JSON, passed through as it is; `contestantAdminResult.schema.ts` in `@openvaa/app-shared` gives its shape. */
  account: Record<string, unknown>;
  reveal: ContestantIdentifierReveal;
  'change-address': ContestantAddressChange;
  'send-link': ContestantLinkSent;
  'copy-link': ContestantLinkCopy;
  notify: ContestantNotifyResult;
  announce: MailingStart;
  'mailing-preview': MailingPreview;
  'mailing-test': MailingTest;
  'mailing-start': MailingStart;
}

/** An operation's answer with status 200: its result, or a refusal. */
export type ContestantAdminAnswer<TOperation extends ContestantAdminOperation = ContestantAdminOperation> =
  { ok: true; result: ContestantAdminResults[TOperation] } | { ok: false; refused: ContestantAdminRefusal };

/** The body of a fixed error. */
export interface ContestantAdminErrorBody {
  error: ContestantAdminError;
}

const REFUSED: ParsedContestantAdminRequest = Object.freeze({ ok: false, error: BAD_REQUEST });

/**
 * Parse a request body into one of the operations.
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

  if (operation === 'mailing-preview' || operation === 'mailing-test' || operation === 'mailing-start')
    return mailingRequest(operation, body.project_id, body);

  if (!isEntityType(body.entity_type)) return null;
  const base: RequestBase = { projectId: body.project_id.toLowerCase(), entityType: body.entity_type };

  if (operation === 'list' || operation === 'matches') {
    const query = queryOf(body.query);
    const filters = filtersOf(body.filters);
    if (query === MALFORMED || filters === null) return null;
    if (operation === 'matches') return { operation, ...base, query, filters };
    const page = pageOf(body.page);
    const locale = optional(body.locale, isLocale);
    if (page === null || locale === MALFORMED) return null;
    return { operation, ...base, query, filters, page, locale };
  }

  if (operation === 'announce') {
    const { request_id: requestId, entity_ids: entityIds } = body;
    if (!isUuid(requestId) || !Array.isArray(entityIds) || !entityIds.every(isUuid)) return null;
    if (entityIds.length === 0 || entityIds.length > MAX_ANNOUNCED) return null;
    return {
      operation,
      ...base,
      requestId: requestId.toLowerCase(),
      entityIds: [...new Set(entityIds.map((id) => id.toLowerCase()))]
    };
  }

  if (!isUuid(body.entity_id)) return null;
  const entityId = body.entity_id.toLowerCase();

  if (operation === 'account') return { operation, ...base, entityId };

  if (operation === 'reveal') {
    if (!isUuid(body.user_id)) return null;
    return { operation, ...base, entityId, userId: body.user_id.toLowerCase() };
  }

  if (operation === 'change-address') {
    if (!isUuid(body.user_id)) return null;
    const email = normalizedEmail(body.email);
    if (email === null) return null;
    return { operation, ...base, entityId, userId: body.user_id.toLowerCase(), email };
  }

  if (operation === 'send-link' || operation === 'copy-link') {
    const userId = optional(body.user_id, isUuid);
    const invitationId = optional(body.invitation_id, isUuid);
    const mail = optional(body.mail, isMailKind);
    if (userId === MALFORMED || invitationId === MALFORMED || mail === MALFORMED) return null;
    let target: LinkTarget;
    if (userId !== null && invitationId === null)
      target = { kind: 'account', userId: userId.toLowerCase(), mail: mail ?? 'recovery' };
    else if (invitationId !== null && userId === null && mail !== 'recovery')
      target = { kind: 'invitation', invitationId: invitationId.toLowerCase() };
    else return null;
    return { operation, ...base, entityId, target };
  }

  return null;
}

/** A request about a mailing, or null when it is malformed. The recipient is the first when absent. */
function mailingRequest(
  operation: MailingRequest['operation'],
  projectId: string,
  body: Record<string, unknown>
): MailingRequest | null {
  if (!isUuid(body.mailing_id)) return null;
  const base = { projectId: projectId.toLowerCase(), mailingId: body.mailing_id.toLowerCase() };
  if (operation === 'mailing-start') {
    const { digest, updated_at: updatedAt, recipients } = body;
    if (typeof digest !== 'string' || !/^[0-9a-f]{32}$/.test(digest)) return null;
    if (typeof updatedAt !== 'string' || !/^[0-9T:.+Z-]{10,40}$/.test(updatedAt) || Number.isNaN(Date.parse(updatedAt)))
      return null;
    if (!isCount(recipients)) return null;
    return { operation, ...base, digest, updatedAt, recipients };
  }
  const recipient = isAbsent(body.recipient) ? 0 : body.recipient;
  if (!isCount(recipient)) return null;
  return { operation, ...base, recipient };
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** The search text: trimmed, null when absent or empty, malformed when not a string or longer than {@link QUERY_MAX_LENGTH}. */
function queryOf(value: unknown): string | null | typeof MALFORMED {
  if (isAbsent(value)) return null;
  if (typeof value !== 'string') return MALFORMED;
  const trimmed = value.trim();
  if (trimmed.length > QUERY_MAX_LENGTH) return MALFORMED;
  return trimmed === '' ? null : trimmed;
}

/** Every filter, none left out. */
type AllFilters = Required<ContestantListFilters>;

/** How the value of each filter is read. */
const FILTER_READERS: { [K in keyof AllFilters]: (value: unknown) => AllFilters[K] | typeof MALFORMED } = {
  account_state: oneOf(CONTESTANT_ACCOUNT_STATES),
  last_sign_in: oneOf(CONTESTANT_LAST_SIGN_INS),
  confirmed: booleanOf,
  nominated: booleanOf,
  required_info_missing: booleanOf,
  unanswered: oneOf(CONTESTANT_UNANSWERED),
  election_id: uuidOf,
  constituency_id: uuidOf,
  organization_id: uuidOf
};

/** The filters, or null when they or one of them is malformed. An absent or null filter is left out. */
function filtersOf(value: unknown): ContestantListFilters | null {
  if (isAbsent(value)) return {};
  if (!isPlainObject(value)) return null;
  const filters: Partial<AllFilters> = {};
  for (const key of Object.keys(FILTER_READERS) as Array<keyof AllFilters>) {
    if (!isAbsent(value[key]) && !readFilter(filters, key, value[key])) return null;
  }
  return filters;
}

/** Read one filter into `filters`; false when its value is malformed. */
function readFilter<TKey extends keyof AllFilters>(filters: Partial<AllFilters>, key: TKey, value: unknown): boolean {
  const filter = FILTER_READERS[key](value);
  if (filter === MALFORMED) return false;
  filters[key] = filter;
  return true;
}

function oneOf<TValue extends string>(values: ReadonlyArray<TValue>): (value: unknown) => TValue | typeof MALFORMED {
  return (value) => values.find((member) => member === value) ?? MALFORMED;
}

function booleanOf(value: unknown): boolean | typeof MALFORMED {
  return typeof value === 'boolean' ? value : MALFORMED;
}

function uuidOf(value: unknown): string | typeof MALFORMED {
  return isUuid(value) ? value.toLowerCase() : MALFORMED;
}

/** The page: 1 when absent, at most {@link MAX_PAGE}, null when not an integer of at least 1. */
function pageOf(value: unknown): number | null {
  if (isAbsent(value)) return 1;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) return null;
  return Math.min(value, MAX_PAGE);
}

function isEntityType(value: unknown): value is ContestantAdminEntityType {
  return typeof value === 'string' && (CONTESTANT_ADMIN_ENTITY_TYPES as ReadonlyArray<string>).includes(value);
}

function isLocale(value: unknown): value is string {
  return typeof value === 'string' && LOCALE_PATTERN.test(value);
}
