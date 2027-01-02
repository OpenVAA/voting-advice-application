/**
 * The flow of a notice that the database asks for: from a request that names one row to the mails about it, every effect injected.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. `support-notify` and `limit-notify` import the flow by relative path, and `account-notice`, whose mail goes to one person and may be the deployment's, the steps its own flow shares with it: {@link claimRequested}, {@link releaseClaim} and {@link recordSent}.
 *
 * The flow, in order: the caller must present a service-role key, compared in constant time, before the body is read; the body names one row; the claim decides whether a mail goes out and, for a row that exists, names its project, to which every later log line is bound; a project the function does not serve releases the claim; each recipient gets one mail with that recipient alone in `To`, in the project's default locale; at least one accepted mail marks the notice sent, and none releases the claim. Every answer is `{ status }` with one of {@link NOTICE_ANSWER_STATUSES}, so no answer names a recipient.
 */

import { bindLog, describeFailure, say, sendLogged } from './failureDetail.ts';
import { isPlainObject, isUuid } from './guards.ts';
import { mailSettingsOrEmpty } from './mailSettings.ts';
import { appNameOf, resolveMailLocale } from './mailTemplates.ts';
import { platformRequestId } from './platformCaller.ts';
import type { CountMail, Log } from './failureDetail.ts';
import type { OutgoingMail } from './mailer.ts';
import type { MailLocale, MailSettings, RenderedMail } from './mailTemplates.ts';
import type { MailSender } from './mailTransport.ts';
import type { PlatformRequestId } from './platformCaller.ts';
import type { ServedProjectDecision } from './servedProject.ts';

/** Every status an answer carries. */
export const NOTICE_ANSWER_STATUSES = [
  // The request presents no service-role key.
  'unauthorized',
  // The body names no row.
  'bad-request',
  // The keys or the served project could not be read, or the claim failed or answered out of shape.
  'internal',
  // Nothing to say: the row is unknown, or its notice was sent, was claimed a moment ago or is no longer needed.
  'done',
  // The project has nobody to tell; the notice waits.
  'no-recipient',
  // The project has had its notices for now; this one waits.
  'deferred',
  // The function does not serve the project; the claim is released.
  'not-served',
  // At least one recipient's mail was accepted.
  'sent',
  // No recipient's mail was accepted; the claim is released.
  'failed'
] as const;

/** A status an answer carries. */
export type NoticeAnswerStatus = (typeof NOTICE_ANSWER_STATUSES)[number];

/** An answer of the function: the HTTP status and a body of one member. */
export interface NoticeAnswer {
  status: number;
  body: { status: NoticeAnswerStatus };
}

/** The effects one request of the flow uses. */
export interface NoticeDeps {
  /** The values the request presented as keys, its `apikey` header and its Bearer token, as read; see `presentedKeysOf`. */
  presentedKeys: Array<string>;
  /** The service-role keys the platform injects; it may throw on a deployment whose key is not configured. */
  serviceRoleKeys: () => Array<string>;
  /** The database's claim of the row's notice. */
  claim: (id: string) => Promise<unknown>;
  /** Hand the claim back, unsent. */
  release: (id: string) => Promise<void>;
  /** Record that a mail was accepted. */
  markSent: (id: string) => Promise<void>;
  /** Whether the function serves the project, and with which origins. */
  served: (projectId: string) => Promise<ServedProjectDecision>;
  /** The project's mail settings. */
  mailSettings: (projectId: string) => Promise<MailSettings>;
  /** Hand one mail to the transport, sent as the given sender. */
  send: (mail: OutgoingMail, sender: MailSender) => Promise<void>;
  /** The counter of one project's mails. */
  countMail: (projectId: string) => CountMail;
  /** The function's logger. */
  log: Log;
}

/** What one kind of notice adds to the flow. */
export interface NoticeKind<TNotice> {
  /** The body's member that holds the row's id. */
  key: string;
  /** The name the `mail` lines give the notice. */
  mail: string;
  /** Read what the notice says from a claim's answer, or null when the answer is out of shape. */
  read: (claimed: Record<string, unknown>) => TNotice | null;
  /** Render the mail. */
  render: (notice: TNotice, at: { locale: MailLocale; appName: string; projectUrl: string }) => RenderedMail;
  /** The address an answer to the mail goes to, or null for none. Without it an answer goes to `MAIL_REPLY_TO`. */
  replyTo?: (notice: TNotice) => string | null;
}

/**
 * Answer one request.
 *
 * @param readBody - Reads the request's body as JSON; called only after the caller presented a service-role key
 * @param deps - The request's effects
 * @param kind - The kind of notice
 * @returns The answer: 401 `unauthorized` for a caller without a service-role key; 400 `bad-request` for a body that names no row; 500 `internal` when the keys or the served decision cannot be read or the claim fails; otherwise 200 with the claim's state, `not-served`, `sent` or `failed`
 */
export async function handleNotice<TNotice>(
  readBody: () => Promise<unknown>,
  deps: NoticeDeps,
  kind: NoticeKind<TNotice>
): Promise<NoticeAnswer> {
  let log = deps.log;
  function answer(status: number, word: NoticeAnswerStatus): NoticeAnswer {
    say({ log }, 'call', { event: 'call', operation: word, status });
    return { status, body: { status: word } };
  }

  const request = await claimRequested(readBody, deps, kind.key);
  if ('refused' in request) return answer(request.status, request.refused);
  const { id, claimed } = request;
  const state = isPlainObject(claimed) ? claimed.state : undefined;
  const projectId = isPlainObject(claimed) && isUuid(claimed.project_id) ? claimed.project_id : null;
  if (projectId !== null) log = bindLog(deps.log, { project: projectId });

  if (state === 'done' || state === 'no-recipient' || state === 'deferred') return answer(200, state);

  const recipients = isPlainObject(claimed) && state === 'send' ? recipientsOf(claimed.recipients) : null;
  const notice = isPlainObject(claimed) && recipients ? kind.read(claimed) : null;
  if (projectId === null || recipients === null || notice === null) {
    say({ log }, 'the claim answered out of shape');
    if (projectId !== null && state === 'send') await releaseClaim(id, deps, log);
    return answer(500, 'internal');
  }

  let served: ServedProjectDecision;
  try {
    served = await deps.served(projectId);
  } catch (error) {
    say({ log }, 'the served project could not be decided; the claim is released', describeFailure(error));
    await releaseClaim(id, deps, log);
    return answer(500, 'internal');
  }
  if (!served.served) {
    say({ log }, 'the project is not served; the claim is released');
    await releaseClaim(id, deps, log);
    return answer(200, 'not-served');
  }

  const settings = await mailSettingsOrEmpty({ log }, () => deps.mailSettings(projectId));
  const locale = resolveMailLocale(settings.defaultLocale, settings);
  const mail = kind.render(notice, {
    locale,
    appName: appNameOf(settings, locale),
    projectUrl: `${served.adminOrigin}/admin/${projectId}`
  });
  const sender: MailSender = { senderName: settings.senderName, adminContact: null, replyTo: kind.replyTo?.(notice) };

  const countMail = deps.countMail(projectId);
  // The mails go out side by side, so the outcome is recorded after about the slowest one, within the time the caller waits.
  const outcomes = await Promise.all(
    recipients.map(async (recipient) => {
      try {
        await sendLogged({ log, countMail }, { mail: kind.mail, locale: mail.locale }, () =>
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
    await releaseClaim(id, deps, log);
    return answer(200, 'failed');
  }
  await recordSent(id, deps, log);
  return answer(200, 'sent');
}

/** The row a request names and what the database answered to its claim, or why the request is refused and the HTTP status of that. */
export type RequestedClaim = { id: string; claimed: unknown } | Extract<PlatformRequestId, { refused: string }>;

/**
 * Admit a request and claim the row it names.
 *
 * @param readBody - Reads the request's body as JSON; called only after the caller presented a service-role key
 * @param deps - The request's effects
 * @param key - The body's member that holds the row's id
 * @returns The id and the claim's answer, of any shape; or `unauthorized` (401), `bad-request` (400), or `internal` (500) when the keys could not be read or the claim failed, which is logged
 */
export async function claimRequested(
  readBody: () => Promise<unknown>,
  {
    presentedKeys,
    serviceRoleKeys,
    claim,
    log
  }: Pick<NoticeDeps, 'presentedKeys' | 'serviceRoleKeys' | 'claim' | 'log'>,
  key: string
): Promise<RequestedClaim> {
  const request = await platformRequestId({ readBody, presentedKeys, serviceRoleKeys, key, log });
  if ('refused' in request) return request;
  try {
    return { id: request.id, claimed: await claim(request.id) };
  } catch (error) {
    say({ log }, 'the claim failed', describeFailure(error));
    return { refused: 'internal', status: 500 };
  }
}

/** Hand the claim back, unsent; a failure is written to `log`, never thrown. */
export async function releaseClaim(id: string, deps: Pick<NoticeDeps, 'release'>, log: Log): Promise<void> {
  try {
    await deps.release(id);
  } catch (error) {
    say({ log }, 'the claim could not be released', describeFailure(error));
  }
}

/** Record that a mail was accepted; a failure is written to `log`, never thrown. */
export async function recordSent(id: string, deps: Pick<NoticeDeps, 'markSent'>, log: Log): Promise<void> {
  try {
    await deps.markSent(id);
  } catch (error) {
    say({ log }, 'the sent mark could not be written', describeFailure(error));
  }
}

/** The addresses of a claim's answer, or null when they are out of shape. */
function recipientsOf(value: unknown): Array<string> | null {
  return Array.isArray(value) && value.every((address) => typeof address === 'string' && address !== '') ? value : null;
}
