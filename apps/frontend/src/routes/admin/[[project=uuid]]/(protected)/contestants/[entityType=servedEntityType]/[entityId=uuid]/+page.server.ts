/**
 * Load one contestant for the Admin App's contestant page, and the page's thirteen form actions.
 *
 * The load reads the entity through the admin's own row-level security, the support summary through the `contestant-admin` Edge Function, and the nominations panel with whether the caller holds `nomination.confirm`. An entity this project does not have, or that the admin cannot see, is a 404. Nominations that could not be read are null and the page still renders, and so is what decides whether voters see the contestant. It also answers the origin the project's Contestant App is served on, null when the project has none to link to. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 *
 * Every action is an `adminFormAction`, which opens with the admin gate before the form is read and before a writer is built. The form is then parsed with explicit checks, and the writer's outcome is mapped to one of these answers:
 *
 * - `{ type: 'saved', version }` for an entity write, `{ type: 'done', … }` for the other writes, `{ type: 'link', link }` for a copied link and `{ type: 'revealed', userId, value }` for a revealed identifier;
 * - for a nomination write, `{ type: 'done', notice, nominations }` or, for a Confirm all of which only some landed, `{ type: 'partial', results, nominations }`, with the nominations read afresh;
 * - `fail(409, { type: 'changed', current })` when the entity was written since the page read it, with the entity as it now is, and `fail(409, { type: 'changed', nominations })` when a nomination was;
 * - `fail(422, { type: 'nominationRefused', outcome, nominations })` for a nomination write the database refused for another reason;
 * - `fail(422, { type: 'refused', reason })` for a refusal the page explains, `name-missing` among them for a fields save that would leave a required name empty;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 *
 * A copied link and a revealed identifier are returned in that one answer only and are never logged.
 */

import { log, VersionedIdsSchema } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { isAcceptedImage } from '#lib/admin/imageUpload.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getProjectLocales, t } from '#lib/i18n/index.ts';
import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
import { adminRpcFailure, badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { jsonFieldOf, versionOf } from '#lib/server/admin/formFields.ts';
import { mailNominationOutcome } from '#lib/server/admin/mailNominationOutcome.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';
import { sameLocalizedName } from '#lib/utils/localizedText.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ContestantAdminRefusal, NominationAction, ServedEntityType } from '@openvaa/app-shared';
import type { ContestantPageRefusal } from '#lib/admin/contestants/labels.ts';
import type {
  AdminContestantEntity,
  AdminEntityChanges,
  AdminEntityUpdateOutcome,
  ContestantLinkTarget,
  EntityTable,
  NominationActionsOutcome
} from '#lib/api/adminWriter.ts';
import type { Actions, RequestEvent } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App contestant]';

/** The longest name or per-locale text the forms accept. */
const MAX_NAME_LENGTH = 200;

/** The longest address the forms accept, as the Edge Function's contract bounds it. */
const MAX_EMAIL_LENGTH = 254;

/** The longest election symbol the database accepts. */
const MAX_SYMBOL_LENGTH = 50;

/** The longest `nominations` field of a Confirm all, checked before it is parsed. */
const MAX_CONFIRM_ALL_LENGTH = 256 * 1024;

/** The admin writer the helpers below take. */
type AdminWriter = ReturnType<typeof createAdminWriter>;
type FunctionRefusal = { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number };

export async function load({ fetch, locals, params, parent, url, untrack }) {
  const { admitted } = await parent();
  if (!admitted) return { contestant: null };

  const type = entityTypeOf(params.entityType);
  const writer = createAdminWriter({ fetch, locals });
  const [entity, account, nominations, mayConfirm, contestantApp, visibility] = await Promise.all([
    writer.getContestantEntity(type, params.entityId),
    writer.getContestantAccount(type, params.entityId),
    readNominations(writer, type, params.entityId),
    writer.callerMayOnProject('nomination.confirm'),
    contestantAppOrigin({ url, untrack }, () => writer.getPrimaryHost()),
    writer.getVoterVisibility(CONTESTANTS[type].name as EntityTable, params.entityId)
  ]);
  if (entity.type === 'not-found' || (account.type === 'refused' && account.reason === 'not-found'))
    error(404, t('error.404'));
  if (entity.type !== 'success' || account.type !== 'success') {
    log.error(`${LOG_PREFIX} The contestant could not be read.`, { entity: entity.type, account: account.type });
    return { contestant: null, failed: true as const };
  }
  return {
    contestant: { type, entity: entity.entity, summary: account.summary },
    nominations,
    mayConfirm,
    contestantAppOrigin: contestantApp,
    visibility: visibility.type === 'success' ? visibility.visibility : null
  };
}

export const actions = {
  saveFields: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const expectedVersion = versionOf(form);
    if (!expectedVersion) return badInput();

    const stored = await writer.getContestantEntity(type, id);
    if (stored.type === 'not-found') return refused('not-found');
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'saveFields.read');
    if (stored.entity.version !== expectedVersion)
      return fail(409, { type: 'changed' as const, current: stored.entity });

    const changes = fieldChanges(stored.entity, form);
    if (changes === null) return badInput();
    if (changes === 'name-missing') return refused('name-missing');
    if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.entity.version };
    return entityWriteAnswer(await writer.updateEntity(type, id, changes, expectedVersion), writer, type, id);
  }),

  setConfirmed: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const expectedVersion = versionOf(form);
    const confirmed = booleanOf(form.get('confirmed'));
    if (!expectedVersion || confirmed === null) return badInput();
    return entityWriteAnswer(await writer.updateEntity(type, id, { confirmed }, expectedVersion), writer, type, id);
  }),

  uploadImage: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const expectedVersion = versionOf(form);
    const file = form.get('image');
    if (!expectedVersion || !isAcceptedImage(file)) return badInput();
    return entityWriteAnswer(await writer.uploadEntityImage(type, id, file, expectedVersion), writer, type, id);
  }),

  detach: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const userId = uuidOf(form.get('userId'));
    if (!userId) return badInput();
    const outcome = await writer.detachEditor(type, id, userId);
    if (outcome.type === 'success') return { type: 'done' as const, notice: 'detached' as const };
    if (outcome.type === 'not-found') return refused('not-found');
    return rpcRefusal(outcome.type, 'detach');
  }),

  createInvitation: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const email = emailOf(form.get('email'));
    if (!email) return badInput();
    const outcome = await writer.createInvitation(type, id, email);
    if (outcome.type === 'success') return { type: 'done' as const, notice: 'invitationCreated' as const };
    if (outcome.type === 'duplicate') return refused('duplicate');
    return rpcRefusal(outcome.type, 'createInvitation');
  }),

  replaceInvitation: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const invitationId = uuidOf(form.get('invitationId'));
    const rawEmail = form.get('email');
    const email = rawEmail === null || rawEmail === '' ? undefined : emailOf(rawEmail);
    if (!invitationId || email === null) return badInput();
    const outcome = await writer.replaceInvitation(type, id, invitationId, email === undefined ? {} : { email });
    if (outcome.type === 'success')
      return { type: 'done' as const, notice: 'invitationReplaced' as const, code: outcome.code };
    return rpcRefusal(outcome.type, 'replaceInvitation');
  }),

  changeAddress: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const userId = uuidOf(form.get('userId'));
    const email = emailOf(form.get('email'));
    if (!userId || !email) return badInput();
    const outcome = await writer.changeAddress(type, id, userId, email);
    if (outcome.type !== 'success') return functionRefusal(outcome, 'changeAddress');
    return {
      type: 'done' as const,
      notice: outcome.auditFailed
        ? ('addressChangedAuditFailed' as const)
        : outcome.noticeFailed
          ? ('addressChangedNoticeFailed' as const)
          : ('addressChanged' as const)
    };
  }),

  sendLink: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const linkTarget = linkTargetOf(form);
    if (!linkTarget) return badInput();
    const outcome = await writer.sendSignInLink(type, id, linkTarget);
    if (outcome.type !== 'success') return functionRefusal(outcome, 'sendLink');
    return { type: 'done' as const, notice: 'linkSent' as const };
  }),

  copyLink: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const linkTarget = linkTargetOf(form);
    if (!linkTarget) return badInput();
    const outcome = await writer.copySignInLink(type, id, linkTarget);
    if (outcome.type !== 'success') return functionRefusal(outcome, 'copyLink');
    return { type: 'link' as const, link: outcome.link };
  }),

  reveal: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const userId = uuidOf(form.get('userId'));
    if (!userId) return badInput();
    const outcome = await writer.revealIdentifier(type, id, userId);
    if (outcome.type !== 'success') return functionRefusal(outcome, 'reveal');
    return { type: 'revealed' as const, userId, value: outcome.value };
  }),

  setNominationConfirmed: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const nominationId = uuidOf(form.get('nominationId'));
    const version = versionOf(form, 'version');
    const confirmed = booleanOf(form.get('confirmed'));
    if (!nominationId || !version || confirmed === null) return badInput();
    const action: NominationAction = { action: confirmed ? 'confirm' : 'unconfirm', id: nominationId, version };
    return nominationWriteAnswer(
      await writer.nominationActions([action]),
      writer,
      type,
      id,
      confirmed ? 'nominationConfirmed' : 'nominationUnconfirmed'
    );
  }),

  saveNominationSymbol: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const nominationId = uuidOf(form.get('nominationId'));
    const version = versionOf(form, 'version');
    const symbol = symbolOf(form.get('symbol'));
    if (!nominationId || !version || symbol === undefined) return badInput();
    return nominationWriteAnswer(
      await writer.nominationActions([{ action: 'symbol', id: nominationId, version, symbol }]),
      writer,
      type,
      id,
      'symbolSaved'
    );
  }),

  confirmAllNominations: adminFormAction(async (event, form, writer) => {
    const { type, id } = target(event);
    const entries = confirmAllEntriesOf(form.get('nominations'));
    if (!entries) return badInput();
    const confirms: Array<NominationAction> = entries.map((entry) => ({ action: 'confirm', ...entry }));
    return nominationWriteAnswer(await writer.nominationActions(confirms), writer, type, id, 'nominationsConfirmed');
  })
} satisfies Actions;

/** The entity the URL names. The params are already checked by the route's matchers. */
function target({ params }: RequestEvent): { type: ServedEntityType; id: string } {
  return { type: entityTypeOf(params.entityType), id: params.entityId };
}

/**
 * The answer to an entity write. `changed` carries the entity as it now is, read afresh.
 */
async function entityWriteAnswer(
  outcome: AdminEntityUpdateOutcome,
  writer: AdminWriter,
  type: ServedEntityType,
  id: string
) {
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const, version: outcome.version };
    case 'changed': {
      const current = await writer.getContestantEntity(type, id);
      if (current.type !== 'success') return internalError(LOG_PREFIX, 'entity.reread');
      return fail(409, { type: 'changed' as const, current: current.entity });
    }
    case 'forbidden':
      return forbidden();
    case 'failure':
      return internalError(LOG_PREFIX, 'entity.write');
  }
}

/** The nominations of the entity for the panel, or null when they could not be read. */
async function readNominations(writer: AdminWriter, type: ServedEntityType, id: string) {
  const panel = await writer.getNominationPanel(type, id);
  return panel.type === 'success' ? panel.nominations : null;
}

/**
 * The answer to a nomination write, with the nominations read afresh.
 *
 * Every row landed: `done` with the notice. Every row had changed: 409 `changed`. One row refused for another reason: 403 for `forbidden`, otherwise 422 with its outcome. Several rows, some of which landed or were refused differently: `partial` with every result.
 *
 * A call that recorded notices has them mailed through `mailNominationOutcome`; whether the mail goes out does not change the answer.
 */
async function nominationWriteAnswer(
  outcome: NominationActionsOutcome,
  writer: AdminWriter,
  type: ServedEntityType,
  id: string,
  notice: 'nominationConfirmed' | 'nominationUnconfirmed' | 'symbolSaved' | 'nominationsConfirmed'
) {
  if (outcome.type !== 'success') return adminRpcFailure(outcome, LOG_PREFIX, 'nominationActions');

  if (outcome.batchId !== null) await mailNominationOutcome(writer, outcome.batchId, LOG_PREFIX);
  const { results } = outcome;
  const nominations = await readNominations(writer, type, id);
  if (results.every(({ outcome }) => outcome === 'done')) return { type: 'done' as const, notice, nominations };
  if (results.every(({ outcome }) => outcome === 'changed'))
    return fail(409, { type: 'changed' as const, nominations });
  if (results.length === 1) {
    const [{ outcome: refusal }] = results;
    if (refusal === 'forbidden') return forbidden();
    return fail(422, { type: 'nominationRefused' as const, outcome: refusal, nominations });
  }
  return { type: 'partial' as const, results, nominations };
}

/** The answer to a `contestant-admin` operation that did not succeed. A 403 from the function is a refusal for the caller. */
function functionRefusal(outcome: FunctionRefusal, call: string) {
  if (outcome.type === 'refused') return refused(outcome.reason);
  if (outcome.status === 401 || outcome.status === 403) return forbidden();
  return internalError(LOG_PREFIX, call);
}

/** The answer to an admin write RPC's refusal. */
function rpcRefusal(type: 'forbidden' | 'invalid' | 'failure', call: string) {
  if (type === 'forbidden') return forbidden();
  if (type === 'invalid') return refused('invalid');
  return internalError(LOG_PREFIX, call);
}

function refused(reason: ContestantPageRefusal) {
  return fail(422, { type: 'refused' as const, reason });
}

/** The entity type param, which the route's matcher has already admitted. */
function entityTypeOf(param: string): ServedEntityType {
  if (!isServedEntityType(param)) error(404, t('error.404'));
  return param;
}

/** `true` or `false` from the literal texts, otherwise null. */
function booleanOf(value: FormDataEntryValue | null): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

/** A canonical uuid, or null. */
function uuidOf(value: FormDataEntryValue | null): string | null {
  return isCanonicalUuid(value) ? value : null;
}

/** An address under the Edge Function's rules: trimmed, lower-cased, exactly one `@` with text on both sides, no whitespace, bounded. Otherwise null. */
function emailOf(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length === 0 || email.length > MAX_EMAIL_LENGTH || /\s/.test(email)) return null;
  const parts = email.split('@');
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '') return null;
  return email;
}

/** The account (`userId`) or the invitation (`invitationId`) a link is for. Exactly one must be given. */
function linkTargetOf(form: FormData): ContestantLinkTarget | null {
  const userId = form.get('userId');
  const invitationId = form.get('invitationId');
  if (userId !== null && invitationId === null) {
    const id = uuidOf(userId);
    return id ? { userId: id } : null;
  }
  if (invitationId !== null && userId === null) {
    const id = uuidOf(invitationId);
    return id ? { invitationId: id } : null;
  }
  return null;
}

/** An election symbol, trimmed; a blank one is null, which clears it. `undefined` when absent or longer than the database accepts. */
function symbolOf(value: FormDataEntryValue | null): string | null | undefined {
  if (typeof value !== 'string') return undefined;
  const symbol = value.trim();
  if (symbol.length > MAX_SYMBOL_LENGTH) return undefined;
  return symbol === '' ? null : symbol;
}

/**
 * The nominations a Confirm all names: a JSON list of 1 to 1000 distinct `{ id, version }`, each id a canonical uuid and each version a non-blank text passed as received.
 * @returns The entries, or null for anything else.
 */
function confirmAllEntriesOf(value: FormDataEntryValue | null): Array<{ id: string; version: string }> | null {
  const entries = jsonFieldOf(value, VersionedIdsSchema, MAX_CONFIRM_ALL_LENGTH);
  return entries?.every(({ id, version }) => isCanonicalUuid(id) && version.trim() !== '') ? entries : null;
}

/** Whether a submitted person name is blank: a text that is empty after trimming. An absent field is not blank but malformed. */
function isBlankName(value: FormDataEntryValue | null): boolean {
  return typeof value === 'string' && value.trim() === '';
}

/** A required, bounded person name, trimmed, or null. */
function nameOf(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name === '' || name.length > MAX_NAME_LENGTH ? null : name;
}

/**
 * The per-locale texts of one localized column, from the inputs named `<column>.<locale>`. Only the project's offered locales are read.
 * @param locales - The project's offered locales.
 * @returns The texts, or null when a text is longer than a name may be.
 */
function localizedInputs(
  form: FormData,
  column: string,
  locales: ReadonlyArray<string>
): Record<string, string> | null {
  const texts: Record<string, string> = {};
  for (const locale of locales) {
    const value = form.get(`${column}.${locale}`);
    if (value === null) continue;
    if (typeof value !== 'string' || value.length > MAX_NAME_LENGTH) return null;
    texts[locale] = value;
  }
  return texts;
}

/**
 * The columns a fields form changes, merged over the stored entity: only a column whose value differs from the stored one is included. Only the project's offered locales are read; a stored text in another locale is kept.
 * @returns The changes; `'name-missing'` when a candidate's first or last name is blank or an organization's name would be left with no text; null for other input the page does not accept.
 */
function fieldChanges(stored: AdminContestantEntity, form: FormData): AdminEntityChanges | 'name-missing' | null {
  const changes: AdminEntityChanges = {};
  const locales = getProjectLocales();

  const shortNameInputs = localizedInputs(form, 'short_name', locales);
  if (!shortNameInputs) return null;
  const shortName = mergeLocalizedField(stored.shortName, shortNameInputs, locales);
  if (!sameLocalizedName(shortName, stored.shortName)) changes.shortName = shortName;

  if (stored.entityType === 'candidate') {
    const rawFirstName = form.get('first_name');
    const rawLastName = form.get('last_name');
    if (isBlankName(rawFirstName) || isBlankName(rawLastName)) return 'name-missing';
    const firstName = nameOf(rawFirstName);
    const lastName = nameOf(rawLastName);
    if (!firstName || !lastName) return null;
    if (firstName !== stored.firstName) changes.firstName = firstName;
    if (lastName !== stored.lastName) changes.lastName = lastName;
    return changes;
  }

  const nameInputs = localizedInputs(form, 'name', locales);
  if (!nameInputs) return null;
  const name = mergeLocalizedField(stored.name, nameInputs, locales);
  if (name === null) return 'name-missing';
  if (!sameLocalizedName(name, stored.name)) changes.name = name;
  return changes;
}
