/**
 * The notification flow of `support-notify`: from a request to its answer, every effect injected.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest. `index.ts` wires the effects.
 *
 * The flow, in order: the caller must present a service-role key, compared in constant time, before the body is read; the body names one ticket; the claim decides whether a mail goes out and, for a ticket that exists, names its project, to which every later log line is bound; a project the function does not serve releases the claim; each recipient gets one mail with that recipient alone in `To`, in the project's default locale, with the reporter's address as its Reply-To only when it is verified; at least one accepted mail marks the ticket sent, and none releases the claim. Every answer is `{ status }` with one of {@link NOTIFY_ANSWER_STATUSES}, so no answer names a recipient.
 */

import { renderSupportTicketNotice } from './ticketNotice.ts';
import { constantTimeEqual } from '../_shared/constantTimeEqual.ts';
import { bindLog, describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { bearerToken, isPlainObject, isUuid } from '../_shared/guards.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import { DEFAULT_APP_NAMES, resolveMailLocale } from '../_shared/mailTemplates.ts';
import type { Log } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSettings } from '../_shared/mailTemplates.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { ServedProjectDecision } from '../_shared/servedProject.ts';
import type { SupportTicketNoticeTicket } from './ticketNotice.ts';

/** Every status an answer carries. */
export const NOTIFY_ANSWER_STATUSES = [
  // The request presents no service-role key.
  'unauthorized',
  // The body names no ticket.
  'bad-request',
  // The keys or the served project could not be read, or the claim failed or answered out of shape.
  'internal',
  // The ticket is unknown, no longer open, already notified, or claimed less than ten minutes ago.
  'done',
  // The project has neither an opted-in admin nor an explicit contact; the ticket waits.
  'no-recipient',
  // The project's ten tickets an hour with notices are spent; the ticket waits and the next notice counts it.
  'deferred',
  // The function does not serve the ticket's project; the claim is released.
  'not-served',
  // At least one recipient's mail was accepted.
  'sent',
  // No recipient's mail was accepted; the claim is released.
  'failed'
] as const;

/** A status an answer carries. */
export type NotifyAnswerStatus = (typeof NOTIFY_ANSWER_STATUSES)[number];

/** An answer of the function: the HTTP status and a body of one member. */
export interface NotifyAnswer {
  status: number;
  body: { status: NotifyAnswerStatus };
}

/** The name the `mail` lines give the notice. */
const MAIL_NAME = 'supportTicketNotice';

/** The effects one request of the flow uses. */
export interface NotifyDeps {
  /** The values the request presented as keys, its `apikey` header and its Bearer token, as read; see {@link presentedKeysOf}. */
  presentedKeys: Array<string>;
  /** The service-role keys the platform injects; it may throw on a deployment whose key is not configured. */
  serviceRoleKeys: () => Array<string>;
  /** `public.support_ticket_claim_notification`'s answer for the ticket. */
  claim: (ticketId: string) => Promise<unknown>;
  /** `public.support_ticket_notification_failed`: hand the ticket back, unnotified. */
  release: (ticketId: string) => Promise<void>;
  /** `public.support_ticket_notification_sent`: record that a mail was accepted. */
  markSent: (ticketId: string) => Promise<void>;
  /** Whether the function serves the project, and with which origins. */
  served: (projectId: string) => Promise<ServedProjectDecision>;
  /** The project's mail settings. */
  mailSettings: (projectId: string) => Promise<MailSettings>;
  /** Hand one mail to the transport, sent as the given sender. */
  send: (mail: OutgoingMail, sender: MailSender) => Promise<void>;
  /** The function's logger. */
  log: Log;
}

/** A claim that sends: its project, its recipients, the earlier waiting tickets and the ticket. */
interface SendClaim {
  projectId: string;
  recipients: Array<string>;
  waiting: number;
  ticket: SupportTicketNoticeTicket;
}

/**
 * Answer one request.
 *
 * @param readBody - Reads the request's body as JSON; called only after the caller presented a service-role key
 * @param deps - The request's effects
 * @returns The answer: 401 `unauthorized` for a caller without a service-role key; 400 `bad-request` for a body that names no ticket; 500 `internal` when the keys or the served decision cannot be read or the claim fails; otherwise 200 with the claim's state, `not-served`, `sent` or `failed`
 */
export async function handleNotify(readBody: () => Promise<unknown>, deps: NotifyDeps): Promise<NotifyAnswer> {
  let log = deps.log;
  function answer(status: number, word: NotifyAnswerStatus): NotifyAnswer {
    say({ log }, 'call', { event: 'call', operation: word, status });
    return { status, body: { status: word } };
  }

  let admitted: boolean;
  try {
    admitted = presentsServiceRoleKey(deps.presentedKeys, deps.serviceRoleKeys());
  } catch (error) {
    say({ log }, 'the service-role keys could not be read', describeFailure(error));
    return answer(500, 'internal');
  }
  if (!admitted) return answer(401, 'unauthorized');

  let ticketId: string;
  try {
    const body = await readBody();
    if (!isPlainObject(body) || !isUuid(body.ticket_id)) return answer(400, 'bad-request');
    ticketId = body.ticket_id;
  } catch {
    return answer(400, 'bad-request');
  }

  let claimed: unknown;
  try {
    claimed = await deps.claim(ticketId);
  } catch (error) {
    say({ log }, 'the claim failed', describeFailure(error));
    return answer(500, 'internal');
  }
  const state = isPlainObject(claimed) ? claimed.state : undefined;
  const projectId = isPlainObject(claimed) && isUuid(claimed.project_id) ? claimed.project_id : null;
  if (projectId !== null) log = bindLog(deps.log, { project: projectId });

  if (state === 'done' || state === 'no-recipient' || state === 'deferred') return answer(200, state);

  const claim = projectId === null ? null : sendClaimOf(claimed, projectId);
  if (claim === null) {
    say({ log }, 'the claim answered out of shape');
    if (projectId !== null && state === 'send') await release(ticketId, deps, log);
    return answer(500, 'internal');
  }

  let served: ServedProjectDecision;
  try {
    served = await deps.served(claim.projectId);
  } catch (error) {
    say({ log }, 'the served project could not be decided; the claim is released', describeFailure(error));
    await release(ticketId, deps, log);
    return answer(500, 'internal');
  }
  if (!served.served) {
    say({ log }, 'the project is not served; the claim is released');
    await release(ticketId, deps, log);
    return answer(200, 'not-served');
  }

  const settings = await mailSettingsOrEmpty({ log }, () => deps.mailSettings(claim.projectId));
  const locale = resolveMailLocale(settings.defaultLocale, settings);
  const mail = renderSupportTicketNotice({
    locale,
    appName: settings.appNames[locale] ?? DEFAULT_APP_NAMES[locale],
    ticket: claim.ticket,
    waiting: claim.waiting,
    link: `${served.adminOrigin}/admin/${claim.projectId}/support?ticket=${ticketId}`
  });
  const replyTo = claim.ticket.reply_verified && claim.ticket.reply_email ? claim.ticket.reply_email : null;
  const sender: MailSender = { senderName: settings.senderName, adminContact: null, replyTo };

  // The mails go out side by side, so the outcome is recorded after about the slowest one, within the time the caller waits.
  const outcomes = await Promise.all(
    claim.recipients.map(async (recipient) => {
      try {
        await sendLogged({ log }, { mail: MAIL_NAME, locale: mail.locale }, () =>
          deps.send({ ...mail, to: recipient }, sender)
        );
        return true;
      } catch {
        // Its `mail` line names the failure; the other recipients are still mailed.
        return false;
      }
    })
  );
  const accepted = outcomes.filter(Boolean).length;

  if (accepted === 0) {
    await release(ticketId, deps, log);
    return answer(200, 'failed');
  }
  try {
    await deps.markSent(ticketId);
  } catch (error) {
    say({ log }, 'the sent mark could not be written', describeFailure(error));
  }
  return answer(200, 'sent');
}

/**
 * Whether any presented value equals any service-role key. Every pair is compared in constant time and every comparison runs, so the time taken does not tell which value, or which key, was close.
 */
function presentsServiceRoleKey(presented: ReadonlyArray<string>, keys: ReadonlyArray<string>): boolean {
  let match = false;
  for (const value of presented) {
    for (const key of keys) {
      if (key === '') continue;
      match = constantTimeEqual(value, key) || match;
    }
  }
  return match;
}

/**
 * The values a request presents as keys: its `apikey` header, and the token of an `Authorization: Bearer` header.
 *
 * @param headers - The two headers, each null when absent
 * @returns The non-empty values, the `apikey` first
 */
export function presentedKeysOf(headers: { apikey: string | null; authorization: string | null }): Array<string> {
  return [headers.apikey, bearerToken(headers.authorization)].filter(
    (key): key is string => key !== null && key !== ''
  );
}

/** Hand the ticket back unnotified; a failure is logged, never thrown. */
async function release(ticketId: string, deps: NotifyDeps, log: Log): Promise<void> {
  try {
    await deps.release(ticketId);
  } catch (error) {
    say({ log }, 'the claim could not be released', describeFailure(error));
  }
}

/** A sending claim read from the claim's answer, or null when the answer is out of shape. */
function sendClaimOf(claimed: unknown, projectId: string): SendClaim | null {
  if (!isPlainObject(claimed) || claimed.state !== 'send') return null;
  const { recipients, waiting, ticket } = claimed;
  if (!Array.isArray(recipients) || !recipients.every((address) => typeof address === 'string' && address !== ''))
    return null;
  if (!isPlainObject(ticket)) return null;
  if (typeof ticket.reference !== 'string' || typeof ticket.message !== 'string') return null;
  return {
    projectId,
    recipients,
    waiting: typeof waiting === 'number' && Number.isInteger(waiting) && waiting > 0 ? waiting : 0,
    ticket: {
      reference: ticket.reference,
      category: typeof ticket.category === 'string' ? ticket.category : 'other',
      message: ticket.message,
      reply_email: textOrNull(ticket.reply_email),
      reply_verified: ticket.reply_verified === true,
      app: textOrNull(ticket.app),
      route_id: textOrNull(ticket.route_id),
      locale: textOrNull(ticket.locale),
      build: textOrNull(ticket.build),
      entity_type: textOrNull(ticket.entity_type),
      entity_id: textOrNull(ticket.entity_id)
    }
  };
}

/** A non-empty string as it is, else null. */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}
