/**
 * The seven operations of contestant-admin, each a function of a parsed request, the verified caller and injected effects.
 *
 * Pure: no Deno imports, no URL imports, no reference to the Deno global and no client, so every path is a unit test. The handler has already checked the caller's authority on the project; the actor every audited SQL call records is the caller the handler verified, never a value the body carried.
 *
 * THE ORDER IS THE CONTRACT. An address change asks the database whether the new address may be set before the auth API is called, records the change after it succeeded, and only then mails the notices; a notice that fails is reported and the change stands. A record of a change already made is attempted up to {@link AUDIT_ATTEMPTS} times; when every attempt fails, a fixed `audit-missing` line is logged and the change is answered with `auditFailed`, since it stands. A link is minted only after the database answered that the account or the invitation earns one, which has taken the address's link slots; a failure after that gives the slots back. A link is recorded only once it exists: a sent link after it was mailed, when a record that cannot be written is logged as `audit-missing` and the send stands, and a copied link before it is shown, which is withheld, its slots given back, when its record cannot be written. The outcome notices of a resolution are mailed only after the database has recorded the resolution and claimed its unmailed notices for the caller, which marks them mailed: each claimed contestant's editors get one mail each, a mail that fails is counted and not retried, and the resolution stands. One call claims the notices of at most {@link NOTICE_CLAIM_LIMIT} contestants and answers `more` while others of the batch remain. No log line receives an address, a link, a token hash, an identifier, a name, a reason or the request: only fixed messages and the name and code of a failure.
 */

import { CONTESTANT_ADMIN_REFUSALS, NOTICE_CLAIM_LIMIT, PAGE_SIZE } from './contract.ts';
import { describeFailure } from '../_shared/failureDetail.ts';
import {
  EMPTY_MAIL_SETTINGS,
  renderAddressChangeNotice,
  renderRecoveryMail,
  renderRequestOutcomeNotice,
  renderSignInMail,
  resolveMailLocale
} from '../_shared/mailTemplates.ts';
import { buildSignInLink } from '../_shared/signInLink.ts';
import type { LogDetail } from '../_shared/failureDetail.ts';
import type { IdentityMaskSpec } from '../_shared/identityMask.ts';
import type { MailSettings, RequestOutcomeNotice, SignInMail } from '../_shared/mailTemplates.ts';
import type {
  AccountRequest,
  ChangeAddressRequest,
  ContestantAccountSummary,
  ContestantAdminAnswer,
  ContestantAdminErrorBody,
  ContestantAdminRefusal,
  ContestantAdminRequest,
  ContestantLinkMail,
  ContestantListFilters,
  ContestantListPage,
  LinkRequest,
  ListRequest,
  NotifyRequest,
  RevealRequest
} from './contract.ts';

/** The service-role SQL functions the operations call. */
export type ContestantAdminRpc =
  | 'admin_contestant_page'
  | 'admin_contestant_account'
  | 'admin_identifier_reveal'
  | 'admin_link_request'
  | 'admin_address_change_check'
  | 'admin_audit_record'
  | 'admin_request_notice_claim';

/** A mail ready for the transport. */
export interface OutgoingMail extends SignInMail {
  to: string;
}

/** Every effect an operation has. */
export interface ContestantAdminDeps {
  /** The configured site origin every link points at. */
  siteUrl: string;
  /** How identifiers are masked in the list and the account summary. */
  mask: IdentityMaskSpec;
  /** Call a service-role SQL function with its named arguments. Rejects with the database's error. */
  rpc(name: ContestantAdminRpc, args: Record<string, unknown>): Promise<unknown>;
  /** Set an account's address, confirmed. `email-exists` when the auth service holds the address for another account. */
  updateUserEmail(userId: string, email: string): Promise<'updated' | 'email-exists'>;
  /** The locale an account stored as its preferred one, or null. */
  accountLocale(userId: string): Promise<string | null>;
  /** Make sure a user exists for the address, created without a password when there was none. */
  createPasswordlessUser(email: string): Promise<void>;
  /** Mint a single-use sign-in token for the address and return its hash. */
  mintMagicLink(email: string): Promise<string>;
  /** Mint a single-use recovery token for the existing account of the address and return its hash. */
  mintRecoveryToken(email: string): Promise<string>;
  /** Hand one mail to the transport. Resolves once the transport has accepted it. */
  sendMail(mail: OutgoingMail): Promise<void>;
  /** Give back the link slots a link request took for the address. */
  release(slot: { projectId: string; address: string }): Promise<void>;
  /** The project's default locale and mail overrides. Rejects when they cannot be read. */
  mailSettings(projectId: string): Promise<MailSettings>;
  /** Write one log line. It never receives an address, a link, a token hash, an identifier or a request. */
  log(message: string, detail?: LogDetail): void;
}

/** What an operation answers: its result or a refusal with status 200, or the internal error. */
export type ContestantAdminOutcome = ContestantAdminAnswer | ContestantAdminErrorBody;

/** The audit entries an account summary carries. */
const HISTORY_LIMIT = 20;

/** How many times the record of an action already completed outside the database is attempted. */
const AUDIT_ATTEMPTS = 3;

const INTERNAL: ContestantAdminErrorBody = Object.freeze({ error: 'internal' });

/**
 * Run one parsed request for the verified caller.
 *
 * @param request - The parsed request
 * @param actorId - The id of the caller the handler verified, recorded as the actor of every audited call
 * @param deps - Every effect, injected
 * @returns The operation's answer. Never rejects: an unexpected failure is logged by its name and code and answered as the internal error.
 */
export async function runContestantAdminOperation(
  request: ContestantAdminRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  try {
    switch (request.operation) {
      case 'list':
        return await list(request, deps);
      case 'account':
        return await account(request, deps);
      case 'reveal':
        return await reveal(request, actorId, deps);
      case 'change-address':
        return await changeAddress(request, actorId, deps);
      case 'send-link':
      case 'copy-link':
        return await link(request, actorId, deps);
      case 'notify':
        return await notify(request, actorId, deps);
    }
  } catch (error) {
    say(deps, `the ${request.operation} operation failed`, describeFailure(error));
    return { ...INTERNAL };
  }
}

async function list(request: ListRequest, deps: ContestantAdminDeps): Promise<ContestantAdminOutcome> {
  const page = await deps.rpc('admin_contestant_page', {
    p_project_id: request.projectId,
    p_entity_type: request.entityType,
    p_query: request.query,
    p_filters: sqlFilters(request.filters),
    p_limit: PAGE_SIZE,
    p_offset: (request.page - 1) * PAGE_SIZE,
    p_mask: deps.mask,
    p_locale: request.locale
  });
  if (!isObject(page)) return unexpectedAnswer(deps, 'list');
  return { ok: true, result: page as unknown as ContestantListPage };
}

async function account(request: AccountRequest, deps: ContestantAdminDeps): Promise<ContestantAdminOutcome> {
  const summary = await deps.rpc('admin_contestant_account', {
    p_project_id: request.projectId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_mask: deps.mask,
    p_history_limit: HISTORY_LIMIT
  });
  if (summary === null || summary === undefined) return { ok: false, refused: 'not-found' };
  if (!isObject(summary)) return unexpectedAnswer(deps, 'account');
  return { ok: true, result: summary as unknown as ContestantAccountSummary };
}

async function reveal(
  request: RevealRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const answer = await deps.rpc('admin_identifier_reveal', {
    p_project_id: request.projectId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_user_id: request.userId,
    p_actor: actorId
  });
  const refusal = refusalOf(answer);
  if (refusal !== undefined)
    return refusal === null ? unexpectedAnswer(deps, 'reveal') : { ok: false, refused: refusal };
  if (!isObject(answer) || !Object.hasOwn(answer, 'value')) return unexpectedAnswer(deps, 'reveal');
  const { value } = answer;
  if (value !== null && typeof value !== 'string') return unexpectedAnswer(deps, 'reveal');
  return { ok: true, result: { value } };
}

async function changeAddress(
  request: ChangeAddressRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const check = await deps.rpc('admin_address_change_check', {
    p_project_id: request.projectId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_user_id: request.userId,
    p_new_email: request.email
  });
  const refusal = refusalOf(check);
  if (refusal !== undefined) {
    return refusal === null ? unexpectedAnswer(deps, 'change-address') : { ok: false, refused: refusal };
  }
  if (!isObject(check)) return unexpectedAnswer(deps, 'change-address');
  const oldEmail = typeof check.old_email === 'string' && check.old_email !== '' ? check.old_email : null;

  if ((await deps.updateUserEmail(request.userId, request.email)) === 'email-exists') {
    return { ok: false, refused: 'in-use' };
  }
  const auditFailed = !(await recordCompleted(deps, 'address.change', {
    p_project_id: request.projectId,
    p_actor: actorId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_action: 'address.change',
    p_fields: ['email']
  }));

  const settings = await readMailSettings(request.projectId, deps);
  const notice = renderAddressChangeNotice({
    locale: resolveMailLocale(check.preferred_locale, settings.defaultLocale),
    settings
  });
  const recipients =
    oldEmail === null || oldEmail.toLowerCase() === request.email ? [request.email] : [oldEmail, request.email];
  let noticeFailed = false;
  for (const to of recipients) {
    try {
      await deps.sendMail({ to, ...notice });
    } catch (error) {
      noticeFailed = true;
      say(deps, 'an address-change notice could not be mailed; the change stands', describeFailure(error));
    }
  }
  return { ok: true, result: { email: request.email, noticeFailed, auditFailed } };
}

async function link(request: LinkRequest, actorId: string, deps: ContestantAdminDeps): Promise<ContestantAdminOutcome> {
  const answer = await deps.rpc('admin_link_request', {
    p_project_id: request.projectId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_user_id: request.userId,
    p_invitation_id: request.invitationId,
    p_kind: request.operation === 'send-link' ? 'send' : 'copy'
  });
  const refusal = refusalOf(answer);
  if (refusal !== undefined)
    return refusal === null ? unexpectedAnswer(deps, request.operation) : { ok: false, refused: refusal };
  const eligible = linkEligibility(answer);
  // An answer of no known shape took no slot this function could name, so there is nothing to give back.
  if (eligible === null) return unexpectedAnswer(deps, request.operation);
  const { address, mail } = eligible;
  const record = {
    p_project_id: request.projectId,
    p_actor: actorId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_action: request.operation === 'send-link' ? 'link.send' : 'link.copy',
    p_fields: []
  };

  let url: string;
  try {
    const settings = await readMailSettings(request.projectId, deps);
    const preferred = request.userId === null ? null : await deps.accountLocale(request.userId).catch(() => null);
    const locale = resolveMailLocale(preferred, settings.defaultLocale);
    let tokenHash: string;
    if (mail === 'recovery') {
      tokenHash = await deps.mintRecoveryToken(address);
    } else {
      await deps.createPasswordlessUser(address);
      tokenHash = await deps.mintMagicLink(address);
    }
    if (typeof tokenHash !== 'string' || tokenHash === '') throw new Error('The auth service issued no token hash.');
    url = buildSignInLink({
      siteUrl: deps.siteUrl,
      locale,
      tokenHash,
      type: mail === 'recovery' ? 'recovery' : 'magiclink',
      app: 'contestant'
    });
    if (request.operation === 'send-link') {
      const rendered =
        mail === 'recovery' ? renderRecoveryMail(locale, url, settings) : renderSignInMail(locale, url, settings);
      await deps.sendMail({ to: address, ...rendered });
    }
  } catch (error) {
    say(deps, 'a link could not be issued or mailed; its slot is given back', describeFailure(error));
    return await releasingSlots(deps, request.projectId, address);
  }

  if (request.operation === 'send-link') {
    await recordCompleted(deps, 'link.send', record);
    return { ok: true, result: { mail } };
  }
  if (!(await recordCompleted(deps, 'link.copy', record)))
    return await releasingSlots(deps, request.projectId, address);
  return { ok: true, result: { mail, link: url } };
}

/** One contestant of a notice claim: the addresses of its editors with their stored locales, and its resolved requests. */
interface ClaimedContestant {
  recipients: Array<{ email: string; preferredLocale: string | null }>;
  notices: Array<RequestOutcomeNotice>;
}

async function notify(
  request: NotifyRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const claim = await deps.rpc('admin_request_notice_claim', {
    p_actor: actorId,
    p_project_id: request.projectId,
    p_batch_id: request.batchId,
    p_limit: NOTICE_CLAIM_LIMIT
  });
  const refusal = refusalOf(claim);
  if (refusal !== undefined)
    return refusal === null ? unexpectedAnswer(deps, 'notify') : { ok: false, refused: refusal };
  const claimed = claimedPage(claim);
  if (claimed === null) return unexpectedAnswer(deps, 'notify');
  const { contestants, more } = claimed;
  if (contestants.every(({ recipients }) => recipients.length === 0))
    return { ok: true, result: { mailed: 0, failed: 0, more } };

  const settings = await readMailSettings(request.projectId, deps);
  let mailed = 0;
  let failed = 0;
  for (const { recipients, notices } of contestants) {
    const sent = new Set<string>();
    for (const { email, preferredLocale } of recipients) {
      const address = email.toLowerCase();
      if (sent.has(address)) continue;
      sent.add(address);
      const notice = renderRequestOutcomeNotice({
        locale: resolveMailLocale(preferredLocale, settings.defaultLocale),
        defaultLocale: settings.defaultLocale,
        notices,
        settings
      });
      try {
        await deps.sendMail({ to: email, ...notice });
        mailed += 1;
      } catch (error) {
        failed += 1;
        say(deps, 'a request-outcome notice could not be mailed; the resolution stands', describeFailure(error));
      }
    }
  }
  return { ok: true, result: { mailed, failed, more } };
}

/** The contestants of one claim and whether contestants of the batch remain, or null when the answer is not `{ contestants, remaining }` with a count of the remaining or a contestant is of another shape. */
function claimedPage(answer: unknown): { contestants: Array<ClaimedContestant>; more: boolean } | null {
  if (!isObject(answer)) return null;
  const { remaining } = answer;
  if (typeof remaining !== 'number' || !Number.isInteger(remaining) || remaining < 0) return null;
  const contestants = claimedContestants(answer.contestants);
  return contestants === null ? null : { contestants, more: remaining > 0 };
}

/**
 * The contestants of a notice claim, or null when the list, any entry, recipient or notice is of another shape.
 *
 * Each entry carries `entity_type`, `entity_id`, `recipients` (each a non-empty `email` and a `preferred_locale` that is text or null) and at least one notice: a `parent` notice `linked`, `created`, `rejected` or `removed`, or a `name` notice `approved` or `rejected`, with `requested` and `reason` text or null and `parent_name` an object or null.
 */
function claimedContestants(answer: unknown): Array<ClaimedContestant> | null {
  if (!Array.isArray(answer)) return null;
  const contestants: Array<ClaimedContestant> = [];
  for (const entry of answer) {
    if (!isObject(entry) || typeof entry.entity_type !== 'string' || typeof entry.entity_id !== 'string') return null;
    if (!Array.isArray(entry.recipients) || !Array.isArray(entry.notices) || entry.notices.length === 0) return null;
    const recipients: ClaimedContestant['recipients'] = [];
    for (const recipient of entry.recipients) {
      if (!isObject(recipient) || typeof recipient.email !== 'string' || recipient.email === '') return null;
      const locale = recipient.preferred_locale ?? null;
      if (locale !== null && typeof locale !== 'string') return null;
      recipients.push({ email: recipient.email, preferredLocale: locale });
    }
    const notices: Array<RequestOutcomeNotice> = [];
    for (const notice of entry.notices) {
      const parsed = outcomeNotice(notice);
      if (parsed === null) return null;
      notices.push(parsed);
    }
    contestants.push({ recipients, notices });
  }
  return contestants;
}

/** One claimed notice as the template reads it, or null for a notice of another shape. */
function outcomeNotice(value: unknown): RequestOutcomeNotice | null {
  if (!isObject(value)) return null;
  const requested = value.requested ?? null;
  const reason = value.reason ?? null;
  const parentName = value.parent_name ?? null;
  if (requested !== null && typeof requested !== 'string') return null;
  if (reason !== null && typeof reason !== 'string') return null;
  if (parentName !== null && !isObject(parentName)) return null;
  const values = { requested, reason, parent_name: parentName };
  const { kind, outcome } = value;
  if (
    kind === 'parent' &&
    (outcome === 'linked' || outcome === 'created' || outcome === 'rejected' || outcome === 'removed')
  )
    return { kind, outcome, ...values };
  if (kind === 'name' && (outcome === 'approved' || outcome === 'rejected')) return { kind, outcome, ...values };
  return null;
}

/** Give back the link slots an admitted link request took, and answer the request as failed. */
async function releasingSlots(
  deps: ContestantAdminDeps,
  projectId: string,
  address: string
): Promise<ContestantAdminOutcome> {
  try {
    await deps.release({ projectId, address });
  } catch (releaseError) {
    say(deps, 'the slot could not be given back', describeFailure(releaseError));
  }
  return { ...INTERNAL };
}

/**
 * Record an action already completed outside the database, attempting it up to {@link AUDIT_ATTEMPTS} times.
 * @param action - The audit action, named in the log line of a record that could not be written.
 * @param args - The arguments of `admin_audit_record`.
 * @returns Whether the row was written. A record that could not be written is logged as `audit-missing` with the action and the failure's name and code.
 */
async function recordCompleted(
  deps: ContestantAdminDeps,
  action: string,
  args: Record<string, unknown>
): Promise<boolean> {
  for (let attempt = 1; attempt <= AUDIT_ATTEMPTS; attempt += 1) {
    try {
      await deps.rpc('admin_audit_record', args);
      return true;
    } catch (error) {
      if (attempt === AUDIT_ATTEMPTS)
        say(deps, `audit-missing: the ${action} was completed but could not be recorded`, describeFailure(error));
    }
  }
  return false;
}

/** The filters under the keys the SQL reads, each present only when the request set it. */
function sqlFilters(filters: ContestantListFilters): Record<string, string | boolean> {
  const sql: Record<string, string | boolean> = {};
  if (filters.accountState !== undefined) sql.account_state = filters.accountState;
  if (filters.confirmed !== undefined) sql.confirmed = filters.confirmed;
  if (filters.electionId !== undefined) sql.election_id = filters.electionId;
  if (filters.constituencyId !== undefined) sql.constituency_id = filters.constituencyId;
  return sql;
}

/** The project's mail settings, or the empty settings when they cannot be read: a failed read sends the shipped texts. */
async function readMailSettings(projectId: string, deps: ContestantAdminDeps): Promise<MailSettings> {
  try {
    return await deps.mailSettings(projectId);
  } catch (error) {
    say(deps, 'the mail settings could not be read; the shipped texts are used', describeFailure(error));
    return EMPTY_MAIL_SETTINGS;
  }
}

/**
 * The refusal an answer carries.
 *
 * @returns `undefined` when the answer carries no `refused` key, the reason when it is one of the closed set, and null for any other value
 */
function refusalOf(answer: unknown): ContestantAdminRefusal | null | undefined {
  if (!isObject(answer) || !Object.hasOwn(answer, 'refused')) return undefined;
  const { refused } = answer;
  return typeof refused === 'string' && (CONTESTANT_ADMIN_REFUSALS as ReadonlyArray<string>).includes(refused)
    ? (refused as ContestantAdminRefusal)
    : null;
}

/** The address and the kind of mail of an eligible link answer, or null for an answer of another shape. */
function linkEligibility(answer: unknown): { address: string; mail: ContestantLinkMail } | null {
  if (!isObject(answer)) return null;
  const { email, mail } = answer;
  if (typeof email !== 'string' || email === '') return null;
  if (mail !== 'recovery' && mail !== 'sign-in') return null;
  return { address: email, mail };
}

function unexpectedAnswer(deps: ContestantAdminDeps, operation: string): ContestantAdminErrorBody {
  say(deps, `the database answered the ${operation} operation in an unknown shape`);
  return { ...INTERNAL };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Write one log line. A logger that throws cannot change an answer. */
function say(deps: ContestantAdminDeps, message: string, detail?: LogDetail): void {
  try {
    if (detail === undefined) deps.log(message);
    else deps.log(message, detail);
  } catch {
    // Nothing can be done about a logger that fails, and the answer does not depend on it.
  }
}
