/**
 * One run of a mailing: from the database's request to its answer, every effect injected.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest. `index.ts` wires the effects.
 *
 * The caller must present a service-role key before the body is read. A run claims one batch, which marks its recipients as being sent to, sends each one mail with that recipient alone in `To`, and records what became of each; the record has the database ask for the next run while recipients wait. A run that finds the mail server out of reach claims nobody, and one whose project is not served, or for which that or the project's mail settings cannot be read, gives its batch back before any mail is tried; neither asks for a next run, so an administrator starts the mailing again once the cause is gone. A send that was tried is never tried for that recipient again, since a failure does not always say that the mail was not taken; the one exception is a mail the server itself put off.
 */

import { bindLog, describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { isPlainObject, isUuid } from '../_shared/guards.ts';
import { renderAnnouncementMail, resolveMailLocale } from '../_shared/mailTemplates.ts';
import { massMailRecipients, massMailTemplates, renderMassMail } from '../_shared/massMail.ts';
import { platformRequestId } from '../_shared/platformCaller.ts';
import { appPageUrl } from '../_shared/signInLink.ts';
import type { CountMail, Log } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailSettings, RenderedMail } from '../_shared/mailTemplates.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { MassMailRecipient } from '../_shared/massMail.ts';
import type { ServedProjectDecision } from '../_shared/servedProject.ts';

/** The recipients one run claims, few enough for a run to end well within the time a worker lives. */
export const BATCH_SIZE = 25;

/** The mails of a batch under way at once. */
export const CONCURRENT_SENDS = 5;

/** How many times the record of a batch is attempted. */
const RECORD_ATTEMPTS = 3;

/** How long a mail the server put off waits before its one other attempt. */
export const RETRY_DELAY_MS = 2000;

/** What became of a recipient: `waiting` is one given back untried. */
export interface MassSendOutcome {
  key: string;
  status: 'sent' | 'failed' | 'incomplete' | 'waiting';
  code?: string;
}

/** An answer of the function: the HTTP status and one status word. */
export interface MassSendAnswer {
  status: number;
  body: { status: 'unauthorized' | 'bad-request' | 'internal' | 'done' | 'not-served' | 'unreachable' | 'sent' };
}

/** The effects one run uses. */
export interface MassSendDeps {
  /** The values the request presented as keys; see `presentedKeysOf`. */
  presentedKeys: Array<string>;
  /** The service-role keys the platform injects; it may throw on a deployment whose key is not configured. */
  serviceRoleKeys: () => Array<string>;
  /** `public.mailing_claim`'s answer. */
  claim: (mailingId: string, limit: number) => Promise<unknown>;
  /** `public.mailing_record`. */
  record: (mailingId: string, outcomes: Array<MassSendOutcome>, goOn: boolean) => Promise<void>;
  /** Whether the function serves the project, and with which origins. */
  served: (projectId: string) => Promise<ServedProjectDecision>;
  /** The project's mail settings. */
  mailSettings: (projectId: string) => Promise<MailSettings>;
  /** Resolves when the mail server accepts a connection and the credentials; rejects otherwise. */
  reachable: () => Promise<void>;
  /** Hand one mail to the transport, sent as the given sender. */
  send: (mail: OutgoingMail, sender: MailSender) => Promise<void>;
  /** Resolves after the milliseconds. */
  wait: (milliseconds: number) => Promise<void>;
  /** The counter of one project's mails. */
  countMail: (projectId: string) => CountMail;
  /** The function's logger. */
  log: Log;
}

/**
 * Run one batch.
 *
 * @param readBody - Reads the request's body as JSON; called only after the caller presented a service-role key
 * @param deps - The run's effects
 * @returns 401 `unauthorized`, 400 `bad-request` for a body that names no mailing, 500 `internal` when the keys, the claim, the served decision, the mail settings or the record fail, otherwise 200: `unreachable` when the mail server is, `done` when nobody waits, `not-served` when the batch was given back, `sent` when it was tried
 */
export async function handleMassSend(readBody: () => Promise<unknown>, deps: MassSendDeps): Promise<MassSendAnswer> {
  let log = deps.log;
  function answer(status: number, word: MassSendAnswer['body']['status']): MassSendAnswer {
    say({ log }, 'call', { event: 'call', operation: word, status });
    return { status, body: { status: word } };
  }

  const { presentedKeys, serviceRoleKeys } = deps;
  const request = await platformRequestId({ readBody, presentedKeys, serviceRoleKeys, key: 'mailing_id', log });
  if ('refused' in request) return answer(request.status, request.refused);
  const mailingId = request.id;

  try {
    await deps.reachable();
  } catch (error) {
    say({ log }, 'the mail server is out of reach; nothing claimed', describeFailure(error));
    return answer(200, 'unreachable');
  }

  let claimed: unknown;
  try {
    claimed = await deps.claim(mailingId, BATCH_SIZE);
  } catch (error) {
    say({ log }, 'the claim failed', describeFailure(error));
    return answer(500, 'internal');
  }
  if (claimed === null) return answer(200, 'done');
  const batch = batchOf(claimed);
  if (batch === null) {
    say({ log }, 'the claim answered out of shape');
    return answer(500, 'internal');
  }
  log = bindLog(deps.log, { project: batch.projectId });

  /** Records the batch; false when every attempt failed, on which its recipients stay claimed and are later marked unknown, never sent to again. */
  async function record(outcomes: Array<MassSendOutcome>, goOn: boolean): Promise<boolean> {
    for (let attempt = 1; attempt <= RECORD_ATTEMPTS; attempt += 1) {
      try {
        await deps.record(mailingId, outcomes, goOn);
        return true;
      } catch (error) {
        say({ log }, 'the batch could not be recorded', describeFailure(error));
      }
    }
    return false;
  }
  const untried = batch.recipients.map<MassSendOutcome>(({ key }) => ({ key, status: 'waiting' }));

  let origin: string;
  let settings: MailSettings;
  try {
    const served = await deps.served(batch.projectId);
    if (!served.served) {
      say({ log }, 'the project is not served; the batch is given back');
      return (await record(untried, false)) ? answer(200, 'not-served') : answer(500, 'internal');
    }
    origin = served.origin;
    settings = await deps.mailSettings(batch.projectId);
  } catch (error) {
    say(
      { log },
      'the served project or its mail settings could not be read; the batch is given back',
      describeFailure(error)
    );
    await record(untried, false);
    return answer(500, 'internal');
  }

  const { kind, templates, defaultLocale } = batch;
  const countMail = deps.countMail(batch.projectId);
  function render(recipient: MassMailRecipient): RenderedMail | null {
    if (kind === 'message') return renderMassMail({ recipient, templates, defaultLocale, settings, origin });
    const locale = resolveMailLocale(recipient.preferredLocale, settings);
    return renderAnnouncementMail(locale, appPageUrl({ origin, locale, page: 'register' }), settings);
  }
  async function sendTo(recipient: MassMailRecipient): Promise<MassSendOutcome> {
    const { key, email } = recipient;
    const mail = render(recipient);
    if (mail === null) return { key, status: 'incomplete' };
    for (let retried = false; ; retried = true) {
      try {
        await sendLogged(
          { log, countMail },
          { mail: kind === 'message' ? 'mass' : 'announcement', locale: mail.locale },
          () => deps.send({ ...mail, to: email }, settings)
        );
        return { key, status: 'sent' };
      } catch (error) {
        if (retried || !putOff(error)) return { key, status: 'failed', code: failureCode(error) };
        await deps.wait(RETRY_DELAY_MS);
      }
    }
  }

  const outcomes = new Array<MassSendOutcome>();
  const queue = [...batch.recipients];
  await Promise.all(
    Array.from({ length: CONCURRENT_SENDS }, async () => {
      for (let recipient = queue.shift(); recipient !== undefined; recipient = queue.shift())
        outcomes.push(await sendTo(recipient));
    })
  );

  return (await record(outcomes, true)) ? answer(200, 'sent') : answer(500, 'internal');
}

/** Whether the server refused the mail for now, as it does over its sending rate, with a reply from 400 to 499. */
function putOff(error: unknown): boolean {
  const responseCode = responseCodeOf(error);
  return responseCode !== null && responseCode >= 400 && responseCode < 500;
}

function responseCodeOf(error: unknown): number | null {
  const responseCode = (error as { responseCode?: unknown } | null)?.responseCode;
  return typeof responseCode === 'number' ? responseCode : null;
}

/** The code a failed recipient is reported with: the mail server's reply, else the failure's own code. */
function failureCode(error: unknown): string | undefined {
  return responseCodeOf(error)?.toString() ?? describeFailure(error).code;
}

/** The claimed batch, or null when the claim is of another shape. */
function batchOf(claimed: unknown) {
  if (!isPlainObject(claimed) || !isUuid(claimed.project_id) || typeof claimed.default_locale !== 'string') return null;
  const { kind } = claimed;
  if (kind !== 'message' && kind !== 'announcement') return null;
  const recipients = massMailRecipients(claimed.recipients);
  if (recipients === null) return null;
  return {
    projectId: claimed.project_id,
    /** `message` for a mail an administrator wrote, `announcement` for the fixed one to invited people. */
    kind,
    defaultLocale: claimed.default_locale,
    templates: massMailTemplates(claimed.templates),
    recipients
  };
}
