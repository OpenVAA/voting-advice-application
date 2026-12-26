/**
 * What the pages of the mass mails do on the server: list them, and write, preview, test, send, stop, continue and delete one. Each function takes the admin writer of the request, whose project is the adapter's.
 *
 * - `saveMailing`: `{ type: 'saved' }`, or `fail(409, { type: 'changed', version })` when the texts were saved by somebody else since the form was loaded, or `fail(409, { type: 'started' })` when the mail was sent since then.
 * - `previewMailing`: `{ type: 'preview', preview }`; `testMailing`: `{ type: 'tested', email }`; `startMailing`: `{ type: 'started', recipients }`. Each answers `fail(422, { type: 'refused', reason })` for a refusal of the `contestant-admin` Edge Function.
 * - `controlMailing`: `{ type: 'done' }`, or `fail(409, { type: 'changed' })` for a mailing that is no longer in the state the action is for.
 *
 * Any of them can also answer a 400, a 403, a 404 or a 500 with `{ type: 'error', error }`.
 */

import { MailingTemplatesSchema, MASS_MAIL_MAX_LENGTH } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { serializeContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { pagePermission } from '#lib/admin/features.ts';
import { MAILING_QUERY } from '#lib/admin/mailings/mailingQuery.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import { contestantFiltersOf, MAILINGS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { adminRpcFailure, badInput, internalError } from './actionFailures';
import { mayRead } from './collectionPages';
import { contestantAdminFailure } from './contestantLinks';
import { jsonFieldOf, versionOf } from './formFields';
import type { Mailing, MailingSummary } from '@openvaa/app-shared';
import type { AdminWriter, MailingWriteOutcome } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** The writer's methods over mailings. */
export type MailingWriter = Pick<
  AdminWriter,
  | 'listMailings'
  | 'getMailing'
  | 'getProjectSettings'
  | 'saveMailing'
  | 'deleteMailing'
  | 'stopMailing'
  | 'continueMailing'
  | 'previewMailing'
  | 'testMailing'
  | 'startMailing'
>;

/** What the list page loads. `rows` is null when nothing was read, `error` true when the read failed. */
export type MailingListData = {
  page: number;
  rows: Array<MailingSummary> | null;
  total: number;
  pageCount: number;
  error: boolean;
};

/** What the page of one mailing loads. `search`: the address part of the contestant list that shows its group, for a group that a search describes. `paused`: the mailing is under way, but the project is suspended or archived, which keeps it from being sent. */
export type MailingData = { mailing: Mailing; search: string | null; paused: boolean };

/** What the `save` action of a mailing answers. */
export type MailingReply =
  { type: 'saved' } | { type: 'changed'; version?: string } | { type: 'started' } | { type: 'error'; error: string };

const LOG_PREFIX = '[Admin App mailings]';

/** The longest form taken, in characters. */
const MAX_FORM_LENGTH = 300_000;

/** Load one page of the list. */
export async function loadMailings(
  writer: MailingWriter,
  access: PageAccess,
  params: URLSearchParams
): Promise<MailingListData> {
  const { page } = MAILING_QUERY.parse(params);
  const none = { page, rows: null, total: 0, pageCount: 1 };
  if (!mayRead(access, pagePermission('AdminAppMailings'))) return { ...none, error: false };
  const outcome = await writer.listMailings(page);
  if (outcome.type === 'failure') return { ...none, error: true };
  const { rows, total } = outcome.list;
  return { page, rows, total, pageCount: pageCount(total, MAILINGS_PAGE_SIZE), error: false };
}

/**
 * Load one mailing.
 * @returns The mailing, or null when nothing was read.
 * @throws A 403 without the permission, a 404 for a mailing the project does not have, a 500 for a failed read.
 */
export async function loadMailing(writer: MailingWriter, access: PageAccess, id: string): Promise<MailingData | null> {
  if (!mayRead(access, pagePermission('AdminAppMailings'))) return null;
  const outcome = await writer.getMailing(id);
  if (outcome.type === 'not-found') error(404, t('error.404'));
  if (outcome.type === 'failure') error(500, t('error.500'));
  const { mailing } = outcome;
  const { group } = mailing;
  const project = mailing.status === 'sending' ? await writer.getProjectSettings() : null;
  if (project?.type === 'failure') error(500, t('error.500'));
  return {
    mailing,
    paused: project !== null && project.project.status !== 'active',
    search:
      'ids' in group
        ? null
        : serializeContestantListQuery({
            tab: mailing.entity_type,
            page: 1,
            filters: contestantFiltersOf(group.filters),
            ...(group.query && { q: group.query })
          })
  };
}

/**
 * Save a draft's texts.
 * @param form - `templates`, the subject and the body by locale as JSON, and `expectedVersion`.
 * @param locales - The project's locales.
 */
export async function saveMailing(writer: MailingWriter, id: string, form: FormData, locales: ReadonlyArray<string>) {
  const posted = jsonFieldOf(form.get('templates'), MailingTemplatesSchema, MAX_FORM_LENGTH);
  const version = versionOf(form);
  if (!posted || !version || !Object.keys(posted).every((locale) => locales.includes(locale))) return badInput();
  const templates = Object.fromEntries(
    Object.entries(posted).filter(([, { subject, body }]) => subject.trim() !== '' || body.trim() !== '')
  );
  if (
    Object.values(templates).some(
      ({ subject, body }) => subject.length > MASS_MAIL_MAX_LENGTH.subject || body.length > MASS_MAIL_MAX_LENGTH.body
    )
  )
    return badInput();
  const outcome = await writer.saveMailing(id, templates, version);
  if (outcome.type === 'success') return { type: 'saved' as const };
  if (outcome.type !== 'changed') return writeFailure(outcome, 'saveMailing');
  const stored = await writer.getMailing(id);
  if (stored.type !== 'success') return internalError(LOG_PREFIX, 'getMailing');
  if (stored.mailing.status !== 'draft') return fail(409, { type: 'started' as const });
  return fail(409, { type: 'changed' as const, version: stored.mailing.updated_at });
}

/** Count whom the saved draft goes to now, and render the copy of the posted `recipient`. */
export async function previewMailing(writer: MailingWriter, id: string, form: FormData) {
  const recipient = countOf(form, 'recipient');
  if (recipient === null) return badInput();
  const outcome = await writer.previewMailing(id, recipient);
  if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'previewMailing');
  return { type: 'preview' as const, preview: outcome.preview };
}

/** Mail the copy of the posted `recipient` to the administrator. */
export async function testMailing(writer: MailingWriter, id: string, form: FormData) {
  const recipient = countOf(form, 'recipient');
  if (recipient === null) return badInput();
  const outcome = await writer.testMailing(id, recipient);
  if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'testMailing');
  return { type: 'tested' as const, email: outcome.email };
}

/** Send the draft to the recipients of the preview whose `digest`, `updatedAt` and count of `recipients` are posted. */
export async function startMailing(writer: MailingWriter, id: string, form: FormData) {
  const digest = form.get('digest');
  const updatedAt = form.get('updatedAt');
  const recipients = countOf(form, 'recipients');
  if (typeof digest !== 'string' || typeof updatedAt !== 'string' || recipients === null) return badInput();
  const outcome = await writer.startMailing(id, { digest, updated_at: updatedAt, recipients });
  if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'startMailing');
  return { type: 'started' as const, recipients: outcome.recipients };
}

/** Delete a draft, stop a mailing under way or continue one that stands still. */
export async function controlMailing(writer: MailingWriter, id: string, action: 'delete' | 'stop' | 'continue') {
  const outcome = await writer[`${action}Mailing`](id);
  if (outcome.type === 'success') return { type: 'done' as const };
  if (outcome.type === 'changed') return fail(409, { type: 'changed' as const });
  return writeFailure(outcome, `${action}Mailing`);
}

function writeFailure(outcome: Exclude<MailingWriteOutcome, { type: 'success' | 'changed' }>, call: string) {
  return outcome.type === 'not-found'
    ? fail(404, { type: 'error' as const, error: t('error.404') })
    : adminRpcFailure(outcome, LOG_PREFIX, call);
}

/** A posted whole number, such as a recipient's place among the preview's people, or null for a malformed one. */
function countOf(form: FormData, name: string): number | null {
  const value = form.get(name);
  return typeof value === 'string' && /^\d{1,7}$/.test(value) ? Number(value) : null;
}
