/**
 * The operations of a mass mail in contestant-admin: its preview, the test copy and its start. The mail itself is sent by `mass-mail`.
 *
 * Pure, as `operations.ts` is. Every one reads the saved draft and its recipients from the database, never a text or an address from the request. The start counts again: it goes on only when the texts and the recipients are still those of the preview the caller confirmed, and the database fixes them in the same transaction that checks the daily limit.
 */

import { describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import { massMailProblems, massMailRecipients, massMailTemplates, renderMassMail } from '../_shared/massMail.ts';
import type { MailSettings, RenderedMail } from '../_shared/mailTemplates.ts';
import type { MassMailProblem, MassMailRecipient } from '../_shared/massMail.ts';
import type { MailingPreviewRequest, MailingRequest, MailingStartRequest, MailingTestRequest } from './contract.ts';
import type { ContestantAdminDeps, ContestantAdminOutcome } from './operations.ts';

/** A draft, whom it goes to now, and each recipient's copy, null where no language gives a complete one. */
interface Audience {
  updatedAt: string;
  digest: string;
  contestants: number;
  unreached: number;
  defaultLocale: string;
  recipients: Array<MassMailRecipient>;
  mails: Array<RenderedMail | null>;
  problems: Array<MassMailProblem>;
  settings: MailSettings;
}

/** `mailing-preview`: the recipients counted, what keeps the texts from being sent, and one recipient's copy. */
export async function previewMailing(
  request: MailingPreviewRequest,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const audience = await audienceOf(request, deps);
  if (audience === null) return { ok: false, refused: 'not-found' };
  const left = await deps.rpc('mail_allowance_left', { p_project_id: request.projectId, p_limit: deps.dailyLimit });
  const { recipients, mails, defaultLocale } = audience;
  const locales: Record<string, number> = {};
  for (const mail of mails) if (mail !== null) locales[mail.locale] = (locales[mail.locale] ?? 0) + 1;
  const complete = mails.filter((mail) => mail !== null).length;
  return {
    ok: true,
    result: {
      updated_at: audience.updatedAt,
      digest: audience.digest,
      contestants: audience.contestants,
      unreached: audience.unreached,
      recipients: complete,
      incomplete: mails.length - complete,
      without_account: recipients.filter(({ hasAccount }) => !hasAccount).length,
      locales,
      limit: deps.dailyLimit,
      left: typeof left === 'number' ? left : 0,
      problems: audience.problems,
      people: recipients.map(({ email, variables }) => ({ name: nameOf(variables, defaultLocale), email })),
      sample: mails[request.recipient] ?? null
    }
  };
}

/** `mailing-test`: the recipient's copy mailed to the caller's own address, counted against the daily limit. */
export async function testMailing(
  request: MailingTestRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const audience = await audienceOf(request, deps);
  if (audience === null) return { ok: false, refused: 'not-found' };
  const mail = audience.mails[request.recipient];
  if (!mail) return { ok: false, refused: 'not-ready' };
  const email = await deps.accountAddress(actorId);
  if (email === null) return { ok: false, refused: 'no-address' };
  const admitted = await deps.rpc('mail_allowance_take', {
    p_project_id: request.projectId,
    p_mails: 1,
    p_limit: deps.dailyLimit
  });
  if (admitted !== true) return { ok: false, refused: 'limit' };
  try {
    await sendLogged(deps, { mail: 'mass-test', locale: mail.locale }, () =>
      deps.sendMail({ ...mail, to: email }, audience.settings)
    );
  } catch (error) {
    say(deps, 'a test copy could not be mailed', describeFailure(error));
    return { error: 'internal' };
  }
  return { ok: true, result: { email } };
}

/** `mailing-start`: the recipients fixed as the caller confirmed them, and the first run asked for. */
export async function startMailing(
  request: MailingStartRequest,
  actorId: string,
  deps: ContestantAdminDeps
): Promise<ContestantAdminOutcome> {
  const audience = await audienceOf(request, deps);
  if (audience === null) return { ok: false, refused: 'not-found' };
  if (audience.digest !== request.digest || Date.parse(audience.updatedAt) !== Date.parse(request.updatedAt))
    return { ok: false, refused: 'changed' };
  if (audience.problems.length > 0) return { ok: false, refused: 'not-ready' };
  const answer = await deps.rpc('admin_mailing_start', {
    p_actor: actorId,
    p_project_id: request.projectId,
    p_mailing_id: request.mailingId,
    p_mask: deps.mask,
    p_digest: audience.digest,
    p_expected_updated_at: audience.updatedAt,
    p_incomplete: audience.recipients.filter((_, i) => audience.mails[i] === null).map(({ key }) => key),
    p_limit: deps.dailyLimit
  });
  if (isPlainObject(answer)) {
    const { recipients, refused } = answer;
    if (typeof recipients === 'number') return { ok: true, result: { recipients } };
    if (refused === 'changed' || refused === 'empty' || refused === 'limit') return { ok: false, refused };
  }
  say(deps, 'the mailing-start operation answered out of shape');
  return { error: 'internal' };
}

/** The draft and its recipients now, each copy rendered, or null when the project has no such draft. */
async function audienceOf(request: MailingRequest, deps: ContestantAdminDeps): Promise<Audience | null> {
  const { origin } = deps;
  if (origin === null) throw new Error('the project has no origin');
  const answer = await deps.rpc('admin_mailing_audience', {
    p_project_id: request.projectId,
    p_mailing_id: request.mailingId,
    p_mask: deps.mask
  });
  if (answer === null) return null;
  const recipients = isPlainObject(answer) ? massMailRecipients(answer.recipients) : null;
  if (!isPlainObject(answer) || recipients === null) throw new Error('the audience answered out of shape');
  const {
    updated_at: updatedAt,
    digest,
    contestants,
    unreached,
    default_locale: defaultLocale,
    entity_type: entityType
  } = answer;
  if (
    typeof updatedAt !== 'string' ||
    typeof digest !== 'string' ||
    typeof contestants !== 'number' ||
    typeof unreached !== 'number' ||
    typeof defaultLocale !== 'string' ||
    (entityType !== 'candidate' && entityType !== 'organization')
  )
    throw new Error('the audience answered out of shape');
  const templates = massMailTemplates(answer.templates);
  const settings = await mailSettingsOrEmpty(deps, () => deps.mailSettings(request.projectId, { branded: false }));
  return {
    updatedAt,
    digest,
    contestants,
    unreached,
    defaultLocale,
    recipients,
    mails: recipients.map((recipient) => renderMassMail({ recipient, templates, defaultLocale, settings, origin })),
    problems: massMailProblems({
      templates,
      entityType,
      defaultLocale,
      everyoneHasAccount: recipients.every(({ hasAccount }) => hasAccount)
    }),
    settings
  };
}

/** The contestant's name as the preview lists it: a candidate's own, else the organization's in the project's default language or any other. */
function nameOf(variables: Record<string, unknown>, locale: string): string {
  if ('candidate.last_name' in variables)
    return [variables['candidate.first_name'], variables['candidate.last_name']]
      .filter((name) => typeof name === 'string' && name.trim() !== '')
      .join(' ');
  const names = variables['organization.name'];
  if (!isPlainObject(names)) return '';
  const name = names[locale] ?? Object.values(names)[0];
  return typeof name === 'string' ? name : '';
}
