import { fail } from '@sveltejs/kit';
import { parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { t } from '#lib/i18n/index.ts';
import { adminRpcFailure, badInput, internalError } from '#lib/server/admin/actionFailures.ts';
import { contestantAdminFailure } from '#lib/server/admin/contestantAdminFailure.ts';
import type { AdminWriter, MailingWriteOutcome } from '#lib/api/adminWriter.ts';
import type { MAILING_COMMANDS } from '#lib/commands/admin/mailings.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

const LOG_PREFIX = '[Admin App mailings]';

/**
 * The Commands on the mails sent to many contestants.
 *
 * - `createMailing`: `{ type: 'created', id }`.
 * - `saveMailing`: `{ type: 'saved' }`, or `fail(409, { type: 'changed', version })` when the texts were saved by somebody else since they were read, or `fail(409, { type: 'started' })` when the mail was sent since then.
 * - `previewMailing`: `{ type: 'preview', preview }`; `testMailing`: `{ type: 'tested', email }`; `startMailing`: `{ type: 'started', recipients }`. Each answers `fail(422, { type: 'refused', reason })` for a refusal of the `contestant-admin` Edge Function.
 * - `stopMailing`, `continueMailing` and `deleteMailing`: `{ type: 'done' }`, or `fail(409, { type: 'changed' })` for a mailing that is no longer in the state they are for.
 *
 * Any of them can also answer a 400, a 403, a 404 or a 500 with `{ type: 'error', error }`.
 */
export const mailingCommands = {
  createMailing: async ({ writer }, { recipients }) => {
    let outcome: MailingWriteOutcome<{ id: string }>;
    if ('ids' in recipients) outcome = await writer.createMailing(recipients.entityType, recipients);
    else {
      const query = parseContestantListQuery(new URLSearchParams(recipients.query));
      outcome = await writer.createMailing(query.tab, query);
    }
    return outcome.type === 'success'
      ? { type: 'created' as const, id: outcome.id }
      : // A new draft has no earlier version and no row to miss.
        adminRpcFailure(
          outcome.type === 'changed' || outcome.type === 'not-found' ? { type: 'failure' } : outcome,
          LOG_PREFIX,
          'createMailing'
        );
  },

  saveMailing: async ({ writer }, { id, expectedVersion, templates }) => {
    const locales = projectLocales();
    if (!Object.keys(templates).every((locale) => locales.includes(locale))) return badInput();
    const written = Object.fromEntries(
      Object.entries(templates).filter(([, { subject, body }]) => subject.trim() !== '' || body.trim() !== '')
    );
    const outcome = await writer.saveMailing(id, written, expectedVersion);
    if (outcome.type === 'success') return { type: 'saved' as const };
    if (outcome.type !== 'changed') return writeFailure(outcome, 'saveMailing');
    const stored = await writer.getMailing(id);
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'saveMailing.reread');
    if (stored.mailing.status !== 'draft') return fail(409, { type: 'started' as const });
    return fail(409, { type: 'changed' as const, version: stored.mailing.updated_at });
  },

  previewMailing: async ({ writer }, { id, recipient }) => {
    const outcome = await writer.previewMailing(id, recipient);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'previewMailing');
    return { type: 'preview' as const, preview: outcome.preview };
  },

  testMailing: async ({ writer }, { id, recipient }) => {
    const outcome = await writer.testMailing(id, recipient);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'testMailing');
    return { type: 'tested' as const, email: outcome.email };
  },

  startMailing: async ({ writer }, { id, preview }) => {
    const outcome = await writer.startMailing(id, preview);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'startMailing');
    return { type: 'started' as const, recipients: outcome.recipients };
  },

  stopMailing: ({ writer }, { id }) => control(writer, id, 'stopMailing'),

  continueMailing: ({ writer }, { id }) => control(writer, id, 'continueMailing'),

  deleteMailing: ({ writer }, { id }) => control(writer, id, 'deleteMailing')
} satisfies CommandHandlers<typeof MAILING_COMMANDS, AdminCommandContext>;

async function control(writer: AdminWriter, id: string, method: 'stopMailing' | 'continueMailing' | 'deleteMailing') {
  const outcome = await writer[method](id);
  if (outcome.type === 'success') return { type: 'done' as const };
  if (outcome.type === 'changed') return fail(409, { type: 'changed' as const });
  return writeFailure(outcome, method);
}

function writeFailure(outcome: Exclude<MailingWriteOutcome, { type: 'success' | 'changed' }>, call: string) {
  return outcome.type === 'not-found'
    ? fail(404, { type: 'error' as const, error: t('error.404') })
    : adminRpcFailure(outcome, LOG_PREFIX, call);
}
