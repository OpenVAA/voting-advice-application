import { MAX_ANNOUNCED_ENTITIES } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { linkMailOf } from '#lib/admin/contestants/contestantLinks.ts';
import { parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { adminRpcFailure, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { contestantAdminFailure } from '#lib/server/admin/contestantAdminFailure.ts';
import { mailNominationOutcome } from '#lib/server/admin/mailNominationOutcome.ts';
import { createPreviewLink, removePreviewLink } from '#lib/server/admin/previewLinks.ts';
import {
  addManyTestContestants,
  addOneTestContestant,
  removeTestContestants
} from '#lib/server/admin/testContestants.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';
import type { ContestantLinkChoices } from '#lib/admin/contestants/contestantLinks.ts';
import type { ContestantPageRefusal } from '#lib/admin/contestants/labels.ts';
import type { AdminWriter, ApplyNominationActionsOutcome } from '#lib/api/adminWriter.ts';
import type { CONTESTANT_COMMANDS } from '#lib/commands/admin/contestants.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

const LOG_PREFIX = '[Admin App contestants]';

/**
 * The Commands on the accounts, invitations and links of contestants, and on their nominations' confirmation.
 *
 * - A write answers `{ type: 'done', … }`. A refusal the page explains is `fail(422, { type: 'refused', reason })`, and 403 or 500 is a fixed text.
 * - `confirmNominations` and `saveNominationSymbol` answer `{ type: 'done' }` when every nomination was written, `{ type: 'partial', done, total }` when only some were, `fail(409, { type: 'changed' })` when every one had changed, and for a single one refused otherwise `fail(422, { type: 'nominationRefused', outcome })`. The notices a write recorded are mailed; whether that succeeds does not change the answer.
 * - A registration code, a link and a revealed identifier are each told in one answer alone and are never logged.
 * - `announceInvitations` asked again with the same `requestId` answers for the announcement already started. It refuses with `empty`, `limit`, `changed` or `inactive`.
 */
export const contestantCommands = {
  findContestants: async ({ writer }, { query }) => {
    const outcome = await writer.listContestantIds(parseContestantListQuery(new URLSearchParams(query)));
    if (outcome.type !== 'success') return internalError(LOG_PREFIX, 'findContestants');
    // Those an announcement can name.
    if (outcome.ids.length > MAX_ANNOUNCED_ENTITIES)
      return fail(422, { type: 'refused' as const, reason: 'too-many' as const });
    return { type: 'found' as const, ids: outcome.ids };
  },

  confirmNominations: async ({ writer }, { nominations, confirmed, withParents }) =>
    nominationAnswer(
      await writer.applyNominationActions(
        nominations.map((nomination) =>
          confirmed
            ? { action: 'confirm', ...nomination, ...(withParents && { with_parents: true }) }
            : { action: 'unconfirm', ...nomination }
        )
      ),
      writer
    ),

  saveNominationSymbol: async ({ writer }, { symbol, ...nomination }) =>
    nominationAnswer(
      await writer.applyNominationActions([{ action: 'symbol', ...nomination, symbol: symbol || null }]),
      writer
    ),

  detachAccount: async ({ writer }, { contestant, userId }) => {
    const outcome = await writer.detachAccount(contestant.type, contestant.id, userId);
    if (outcome.type === 'success') return { type: 'done' as const };
    return outcome.type === 'not-found' ? refused('not-found') : rpcRefusal(outcome.type, 'detachAccount');
  },

  removeAccountSecondFactor: async ({ writer }, { contestant, userId }) => {
    const outcome = await writer.removeAccountSecondFactor(contestant.type, contestant.id, userId);
    if (outcome.type === 'success') return { type: 'done' as const };
    return outcome.type === 'not-found' ? refused('not-found') : rpcRefusal(outcome.type, 'removeAccountSecondFactor');
  },

  createInvitation: async ({ writer }, { contestant, email }) => {
    const outcome = await writer.createInvitation(contestant.type, contestant.id, email);
    if (outcome.type === 'success') return { type: 'done' as const };
    return outcome.type === 'duplicate' ? refused('duplicate') : rpcRefusal(outcome.type, 'createInvitation');
  },

  replaceInvitation: async ({ writer }, { contestant, invitationId, ...given }) => {
    const outcome = await writer.replaceInvitation(contestant.type, contestant.id, invitationId, given);
    return outcome.type === 'success'
      ? { type: 'done' as const, code: outcome.code }
      : rpcRefusal(outcome.type, 'replaceInvitation');
  },

  createCodes: async ({ writer }, { entityType, ids, existing }) => {
    // The names are read first: a code is told only once, so nothing may fail after the codes are made.
    const [names, projectName] = await Promise.all([
      writer.listContestantNames(entityType, ids),
      writer.getProjectName()
    ]);
    if (names.type !== 'success') return internalError(LOG_PREFIX, 'createCodes.names');
    const outcome = await writer.createCodes(entityType, ids, existing);
    if (outcome.type === 'mode') return refused('mode');
    if (outcome.type !== 'success') return rpcRefusal(outcome.type, 'createCodes');
    return { type: 'codes' as const, codes: outcome.codes, contestants: names.contestants, projectName };
  },

  changeAccountEmail: async ({ writer }, { contestant, userId, email }) => {
    const outcome = await writer.changeAccountEmail(contestant.type, contestant.id, userId, email);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'changeAccountEmail');
    return { type: 'done' as const, noticeFailed: outcome.noticeFailed, auditFailed: outcome.auditFailed };
  },

  revealIdentifier: async ({ writer }, { contestant, userId }) => {
    const outcome = await writer.revealIdentifier(contestant.type, contestant.id, userId);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'revealIdentifier');
    return {
      type: 'revealed' as const,
      userId,
      value: outcome.value,
      personal_identifiers: outcome.personal_identifiers
    };
  },

  getLinkChoices: async ({ writer, origin }, { contestant }) => {
    const [outcome, contestantApp] = await Promise.all([
      writer.getContestantAccount(contestant.type, contestant.id),
      contestantAppOrigin({ url: new URL(origin), untrack: (read) => read() }, () => writer.getPrimaryHost())
    ]);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'getLinkChoices');
    const { accounts, invitations } = outcome.summary;
    const choices: ContestantLinkChoices = {
      accounts: accounts.map(({ user_id, email, privileged }) => ({ userId: user_id, email, privileged })),
      invitations: invitations
        .filter(({ kind, state }) => kind === 'email' && state === 'open')
        .map(({ id, email }) => ({ id, email })),
      contestantApp: contestantApp !== null
    };
    return { type: 'choices' as const, choices };
  },

  sendLink: async ({ writer }, { contestant, target }) => {
    const outcome = await writer.sendLink(contestant.type, contestant.id, target);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'sendLink');
    return { type: 'done' as const, mail: linkMailOf(target) };
  },

  copyLink: async ({ writer }, { contestant, target }) => {
    const outcome = await writer.copyLink(contestant.type, contestant.id, target);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'copyLink');
    return { type: 'link' as const, link: outcome.link };
  },

  getInvitationAudience: async ({ writer }, { entityType, ids }) => {
    const outcome = await writer.getInvitationAudience(entityType, ids);
    if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'getInvitationAudience');
    return { type: 'audience' as const, audience: outcome.audience };
  },

  announceInvitations: async ({ writer }, { entityType, ids, requestId }) => {
    const outcome = await writer.announceInvitations(entityType, ids, requestId);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, LOG_PREFIX, 'announceInvitations');
    return { type: 'announced' as const, recipients: outcome.recipients };
  },

  addTestContestants: ({ writer, locales }, options) => addManyTestContestants(writer, locales, options),

  addTestContestant: ({ writer, locales }, options) => addOneTestContestant(writer, locales, options),

  removeTestContestants: ({ writer }) => removeTestContestants(writer),

  createPreviewLink: async ({ writer, origin }, options) => {
    const appOrigin = await contestantAppOrigin({ url: new URL(origin), untrack: (read) => read() }, () =>
      writer.getPrimaryHost()
    );
    // In `single` mode one origin serves every app, and the link needs it: it is sent to somebody.
    return createPreviewLink(writer, appOrigin === '' ? origin : appOrigin, options);
  },

  removePreviewLink: ({ writer }, { id }) => removePreviewLink(writer, id)
} satisfies CommandHandlers<typeof CONTESTANT_COMMANDS, AdminCommandContext>;

/** The answer to a write on nominations, after the notices it recorded were mailed. */
async function nominationAnswer(outcome: ApplyNominationActionsOutcome, writer: AdminWriter) {
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'applyNominationActions');
  if (outcome.batchId !== null) await mailNominationOutcome(writer, outcome.batchId, LOG_PREFIX);

  const outcomes = outcome.results.map((result) => result.outcome);
  const done = outcomes.filter((result) => result === 'done').length;
  if (done === outcomes.length) return { type: 'done' as const };
  if (outcomes.every((result) => result === 'changed')) return fail(409, { type: 'changed' as const });
  if (outcomes.length > 1) return { type: 'partial' as const, done, total: outcomes.length };
  if (outcomes[0] === 'forbidden') return forbidden();
  return fail(422, { type: 'nominationRefused' as const, outcome: outcomes[0] });
}

/** The answer to an admin write RPC's refusal. */
function rpcRefusal(type: 'forbidden' | 'invalid' | 'failure', call: string) {
  if (type === 'forbidden') return forbidden();
  return type === 'invalid' ? refused('invalid') : internalError(LOG_PREFIX, call);
}

function refused(reason: ContestantPageRefusal) {
  return fail(422, { type: 'refused' as const, reason });
}
