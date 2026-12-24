/**
 * The eleven operations of contestant-admin, each a function of a parsed request, the verified caller and injected effects.
 *
 * Pure: no Deno imports, no URL imports, no reference to the Deno global and no client, so every path is a unit test. The handler has already checked the caller's authority on the project; the actor every audited SQL call records is the caller the handler verified, never a value the body carried.
 *
 * THE ORDER IS THE CONTRACT. An address change asks the database whether the new address may be set before the auth API is called, records the change after it succeeded, and only then mails the notices; a notice that fails is reported and the change stands. A record of a change already made is attempted up to {@link AUDIT_ATTEMPTS} times; when every attempt fails, a fixed `audit-missing` line is logged and the change is answered with `audit_failed`, since it stands. A link is asked of the database only on a deployment whose auth service has public sign-up closed and admits the confirm page of the locale the link is built in as a redirect target, the two checks `account-access` asks before a contestant's own link; on any other deployment the request is answered with the internal error and takes no slot. A link is minted only after the database answered that the account or the invitation earns one, which has taken the address's link slots; a failure after that gives the slots back. A link is recorded only once it exists: a sent link after it was mailed, when a record that cannot be written is logged as `audit-missing` and the send stands, and a copied link before it is shown, which is withheld, its slots given back, when its record cannot be written. The outcome notices of a resolution are mailed only after the database has recorded the resolution and claimed its unmailed notices for the caller, which marks them mailed: each claimed contestant's editors get one mail each, a mail that fails is counted and not retried, and the resolution stands. One call claims the notices of at most {@link NOTICE_CLAIM_LIMIT} contestants and answers `more` while others of the batch remain. An announcement goes the same way: its addresses are claimed under the request's id before any is mailed, at most {@link ANNOUNCEMENT_CLAIM_LIMIT} a call, and its link opens the registration page and holds no token. The three operations of a mass mail are in `mailings.ts`. No log line receives an address, a link, a token hash, an identifier, a name, a reason or the request: only fixed messages and the name and code of a failure.
 */

import { ANNOUNCEMENT_CLAIM_LIMIT, CONTESTANT_ADMIN_REFUSALS, NOTICE_CLAIM_LIMIT, PAGE_SIZE } from './contract.ts';
import { previewMailing, startMailing, testMailing } from './mailings.ts';
import { describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import { readLinkEligibility } from '../_shared/linkEligibility.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import {
  renderAddressChangeNotice,
  renderAdminRecoveryMail,
  renderAdminSignInMail,
  renderAnnouncementMail,
  renderRequestOutcomeNotice,
  resolveMailLocale
} from '../_shared/mailTemplates.ts';
import { confirmPageUrl, mintAccountLink, registrationPageUrl } from '../_shared/signInLink.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { IdentityMaskSpec } from '../_shared/identityMask.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSettings, RequestOutcomeNotice } from '../_shared/mailTemplates.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { LinkMinter } from '../_shared/signInLink.ts';
import type {
  AccountRequest,
  AnnounceRequest,
  ChangeAddressRequest,
  ContestantAdminAnswer,
  ContestantAdminErrorBody,
  ContestantAdminRefusal,
  ContestantAdminRequest,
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
  | 'admin_request_notice_claim'
  | 'admin_announcement_claim'
  | 'admin_mailing_audience'
  | 'admin_mailing_start'
  | 'mail_allowance_left'
  | 'mail_allowance_take';

/** Every effect an operation has: the minting effects of {@link LinkMinter} and the rest. */
export interface ContestantAdminDeps extends LinkMinter {
  /** The project's own origin, where every link, a Contestant App link, starts, or null when the project has none, and no link is issued. */
  origin: string | null;
  /** How identifiers are masked in the list and the account summary. */
  mask: IdentityMaskSpec;
  /** Call a service-role SQL function with its named arguments. Rejects with the database's error. */
  rpc(name: ContestantAdminRpc, args: Record<string, unknown>): Promise<unknown>;
  /** Set an account's address, confirmed. `email-exists` when the auth service holds the address for another account. */
  updateUserEmail(userId: string, email: string): Promise<'updated' | 'email-exists'>;
  /** The locale an account stored as its preferred one, or null. */
  accountLocale(userId: string): Promise<string | null>;
  /** An account's own address, or null when it has none. */
  accountAddress(userId: string): Promise<string | null>;
  /** The mails to many the project may send in 24 hours. */
  dailyLimit: number;
  /** Whether the served auth settings say public sign-up is disabled and addresses are confirmed by mail only. */
  signUpClosed(): Promise<boolean>;
  /** Whether the auth service admits the confirm page URL as a redirect target. */
  redirectAdmitted(confirmPageUrl: string): Promise<boolean>;
  /** Hand one mail to the transport, sent as the given sender. Resolves once the transport has accepted it. */
  sendMail(mail: OutgoingMail, sender: MailSender): Promise<void>;
  /** Give back the link slots a link request took for the address. */
  release(slot: { projectId: string; address: string }): Promise<void>;
  /** The project's mail settings, with its branding only when `branded`, for a sign-in or recovery mail. Rejects when they cannot be read. */
  mailSettings(projectId: string, options: { branded: boolean }): Promise<MailSettings>;
  /** Write one log line. It never receives an address, a link, a token hash, an identifier or a request; only a `mail` line names the mail's locale. */
  log: Log;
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
      case 'announce':
        return await announce(request, actorId, deps);
      case 'mailing-preview':
        return await previewMailing(request, deps);
      case 'mailing-test':
        return await testMailing(request, actorId, deps);
      case 'mailing-start':
        return await startMailing(request, actorId, deps);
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
    p_filters: request.filters,
    p_limit: PAGE_SIZE,
    p_offset: (request.page - 1) * PAGE_SIZE,
    p_mask: deps.mask,
    p_locale: request.locale
  });
  if (!isPlainObject(page)) return unexpectedAnswer(deps, 'list');
  return { ok: true, result: page };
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
  if (!isPlainObject(summary)) return unexpectedAnswer(deps, 'account');
  return { ok: true, result: summary };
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
  const refused = refusedOutcome(answer, deps, 'reveal');
  if (refused) return refused;
  if (!isPlainObject(answer) || !Object.hasOwn(answer, 'value')) return unexpectedAnswer(deps, 'reveal');
  const { value, identifiers } = answer;
  if ((value !== null && typeof value !== 'string') || !isPlainObject(identifiers)) {
    return unexpectedAnswer(deps, 'reveal');
  }
  return { ok: true, result: { value, identifiers } };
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
  const refused = refusedOutcome(check, deps, 'change-address');
  if (refused) return refused;
  if (!isPlainObject(check)) return unexpectedAnswer(deps, 'change-address');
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

  const settings = await mailSettingsOrEmpty(deps, () => deps.mailSettings(request.projectId, { branded: false }));
  const noticeLocale = resolveMailLocale(check.preferred_locale, settings);
  const notice = renderAddressChangeNotice({ locale: noticeLocale, settings });
  const recipients =
    oldEmail === null || oldEmail.toLowerCase() === request.email ? [request.email] : [oldEmail, request.email];
  let noticeFailed = false;
  for (const to of recipients) {
    try {
      await sendLogged(deps, { mail: 'addressChangeNotice', locale: noticeLocale }, () =>
        deps.sendMail({ to, ...notice }, settings)
      );
    } catch (error) {
      noticeFailed = true;
      say(deps, 'an address-change notice could not be mailed; the change stands', describeFailure(error));
    }
  }
  return { ok: true, result: { email: request.email, notice_failed: noticeFailed, audit_failed: auditFailed } };
}

async function link(request: LinkRequest, actorId: string, deps: ContestantAdminDeps): Promise<ContestantAdminOutcome> {
  const { origin } = deps;
  if (origin === null) {
    say(deps, 'the project has no verified primary host; no link issued');
    return { ...INTERNAL };
  }
  // Both deployment checks come before the database is asked, so a deployment that must not issue links takes no slot.
  if ((await deps.signUpClosed()) !== true) {
    say(deps, 'public sign-up is not disabled on this deployment; no link issued');
    return { ...INTERNAL };
  }
  const settings = await mailSettingsOrEmpty(deps, () =>
    deps.mailSettings(request.projectId, { branded: request.operation === 'send-link' })
  );
  const preferred =
    request.target.kind === 'account' ? await deps.accountLocale(request.target.userId).catch(() => null) : null;
  const locale = resolveMailLocale(preferred, settings);
  if ((await deps.redirectAdmitted(confirmPageUrl({ origin, locale }))) !== true) {
    say(deps, 'the project origin is not admitted by the auth redirect allowlist; no link issued');
    return { ...INTERNAL };
  }

  const answer = await deps.rpc('admin_link_request', {
    p_project_id: request.projectId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_user_id: request.target.kind === 'account' ? request.target.userId : null,
    p_invitation_id: request.target.kind === 'invitation' ? request.target.invitationId : null,
    p_kind: request.operation === 'send-link' ? 'send' : 'copy'
  });
  const refused = refusedOutcome(answer, deps, request.operation);
  if (refused) return refused;
  const eligible = readLinkEligibility(answer);
  // An answer of no known shape took no slot this function could name, so there is nothing to give back.
  if (eligible === null) return unexpectedAnswer(deps, request.operation);
  const { address } = eligible;
  // The database answers whether the account may be mailed at all; which of the two links it gets is the administrator's choice.
  const mail = request.target.kind === 'account' ? request.target.mail : eligible.mail;
  const record = {
    p_project_id: request.projectId,
    p_actor: actorId,
    p_entity_type: request.entityType,
    p_entity_id: request.entityId,
    p_action: request.operation === 'send-link' ? 'link.send' : 'link.copy',
    p_fields: [mail]
  };

  let url: string;
  try {
    url = await mintAccountLink(deps, { origin, address, mail, locale, app: 'contestant' });
    if (request.operation === 'send-link') {
      const rendered =
        mail === 'recovery'
          ? renderAdminRecoveryMail(locale, url, settings)
          : renderAdminSignInMail(locale, url, settings);
      await sendLogged(deps, { mail: mail === 'recovery' ? 'adminRecovery' : 'adminSignIn', locale }, () =>
        deps.sendMail({ to: address, ...rendered }, settings)
      );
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

/** One claimed address and its account's stored locale. */
interface ClaimedRecipient {
  email: string;
  preferredLocale: string | null;
}

/** One contestant of a notice claim: the addresses of its editors with their stored locales, and its resolved requests. */
interface ClaimedContestant {
  recipients: Array<ClaimedRecipient>;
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
  const refused = refusedOutcome(claim, deps, 'notify');
  if (refused) return refused;
  const claimed = claimedPage(claim);
  if (claimed === null) return unexpectedAnswer(deps, 'notify');
  const { contestants, more } = claimed;
  if (contestants.every(({ recipients }) => recipients.length === 0))
    return { ok: true, result: { mailed: 0, failed: 0, more } };

  const settings = await mailSettingsOrEmpty(deps, () => deps.mailSettings(request.projectId, { branded: false }));
  let mailed = 0;
  let failed = 0;
  for (const { recipients, notices } of contestants) {
    const sent = new Set<string>();
    for (const { email, preferredLocale } of recipients) {
      const address = email.toLowerCase();
      if (sent.has(address)) continue;
      sent.add(address);
      const notice = renderRequestOutcomeNotice({
        locale: resolveMailLocale(preferredLocale, settings),
        notices,
        settings
      });
      const { locale } = notice;
      try {
        await sendLogged(deps, { mail: 'requestOutcomeNotice', locale }, () =>
          deps.sendMail({ to: email, ...notice }, settings)
        );
        mailed += 1;
      } catch (error) {
        failed += 1;
        say(deps, 'a request-outcome notice could not be mailed; the resolution stands', describeFailure(error));
      }
    }
  }
  return { ok: true, result: { mailed, failed, more } };
}

/** Mail the next invited addresses of an announcement, each in its account's stored locale, else the project's default. The addresses are claimed before they are mailed, so a repeated request mails nobody twice; a failed send is counted and not retried. */
async function announce(
  request: AnnounceRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const { origin } = deps;
  if (origin === null) {
    say(deps, 'the project has no origin; nothing announced');
    return { ...INTERNAL };
  }
  const claim = await deps.rpc('admin_announcement_claim', {
    p_actor: actorId,
    p_project_id: request.projectId,
    p_request_id: request.requestId,
    p_entity_type: request.entityType,
    p_ids: request.entityIds,
    p_limit: ANNOUNCEMENT_CLAIM_LIMIT
  });
  const page = isPlainObject(claim) && isCount(claim.remaining) ? recipientsOf(claim.recipients) : null;
  if (page === null) return unexpectedAnswer(deps, 'announce');
  const more = (claim as { remaining: number }).remaining > 0;
  if (page.length === 0) return { ok: true, result: { mailed: 0, failed: 0, more } };

  const settings = await mailSettingsOrEmpty(deps, () => deps.mailSettings(request.projectId, { branded: false }));
  let mailed = 0;
  let failed = 0;
  for (const { email, preferredLocale } of page) {
    const locale = resolveMailLocale(preferredLocale, settings);
    const mail = renderAnnouncementMail(locale, registrationPageUrl({ origin, locale }), settings);
    try {
      await sendLogged(deps, { mail: 'announcement', locale }, () => deps.sendMail({ to: email, ...mail }, settings));
      mailed += 1;
    } catch (error) {
      failed += 1;
      say(deps, 'an announcement could not be mailed', describeFailure(error));
    }
  }
  return { ok: true, result: { mailed, failed, more } };
}

/** The contestants of one claim and whether contestants of the batch remain, or null when the answer is not `{ contestants, remaining }` with a count of the remaining or a contestant is of another shape. */
function claimedPage(answer: unknown): { contestants: Array<ClaimedContestant>; more: boolean } | null {
  if (!isPlainObject(answer)) return null;
  const { remaining } = answer;
  if (!isCount(remaining)) return null;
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
    if (!isPlainObject(entry) || typeof entry.entity_type !== 'string' || typeof entry.entity_id !== 'string')
      return null;
    if (!Array.isArray(entry.recipients) || !Array.isArray(entry.notices) || entry.notices.length === 0) return null;
    const recipients = recipientsOf(entry.recipients);
    if (recipients === null) return null;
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

/** The recipients of a claim, or null when the list or an entry is of another shape. */
function recipientsOf(value: unknown): Array<ClaimedRecipient> | null {
  if (!Array.isArray(value)) return null;
  const recipients = new Array<ClaimedRecipient>();
  for (const recipient of value) {
    if (!isPlainObject(recipient) || typeof recipient.email !== 'string' || recipient.email === '') return null;
    const locale = recipient.preferred_locale ?? null;
    if (locale !== null && typeof locale !== 'string') return null;
    recipients.push({ email: recipient.email, preferredLocale: locale });
  }
  return recipients;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** One claimed notice as the template reads it, or null for a notice of another shape. */
function outcomeNotice(value: unknown): RequestOutcomeNotice | null {
  if (!isPlainObject(value)) return null;
  const requested = value.requested ?? null;
  const reason = value.reason ?? null;
  const parentName = value.parent_name ?? null;
  if (requested !== null && typeof requested !== 'string') return null;
  if (reason !== null && typeof reason !== 'string') return null;
  if (parentName !== null && !isPlainObject(parentName)) return null;
  const values = { requested, reason, parentName };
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

/**
 * The outcome of an answer that carries a refusal.
 *
 * @param answer - The database's answer, of any shape
 * @param deps - The effects, for the log line of an unknown refusal
 * @param operation - The operation, named in that log line
 * @returns `undefined` when the answer carries no `refused` key, `{ ok: false, refused }` for a reason of the closed set, and the internal error for any other value
 */
function refusedOutcome(
  answer: unknown,
  deps: ContestantAdminDeps,
  operation: string
): ContestantAdminOutcome | undefined {
  if (!isPlainObject(answer) || !Object.hasOwn(answer, 'refused')) return undefined;
  const { refused } = answer;
  return typeof refused === 'string' && (CONTESTANT_ADMIN_REFUSALS as ReadonlyArray<string>).includes(refused)
    ? { ok: false, refused: refused as ContestantAdminRefusal }
    : unexpectedAnswer(deps, operation);
}

function unexpectedAnswer(deps: ContestantAdminDeps, operation: string): ContestantAdminErrorBody {
  say(deps, `the database answered the ${operation} operation in an unknown shape`);
  return { ...INTERNAL };
}
