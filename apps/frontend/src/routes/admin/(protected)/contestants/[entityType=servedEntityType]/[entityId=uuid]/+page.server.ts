/**
 * Load one contestant for the Admin App's contestant page, and the page's thirteen form actions.
 *
 * The load reads the entity through the admin's own row-level security, the support summary through the `contestant-admin` Edge Function, and the nominations panel with whether the caller holds `nomination.confirm`. An entity this project does not have, or that the admin cannot see, is a 404. Nominations that could not be read are null and the page still renders. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 *
 * Every action opens with the admin gate, before the form is read and before a writer is built. The form is then parsed with explicit checks, and the writer's outcome is mapped to one of these answers:
 *
 * - `{ type: 'saved', version }` for an entity write, `{ type: 'done', … }` for the other writes, `{ type: 'link', link }` for a copied link and `{ type: 'revealed', userId, value }` for a revealed identifier;
 * - for a nomination write, `{ type: 'done', notice, nominations }` or, for a Confirm all of which only some landed, `{ type: 'partial', results, nominations }`, with the nominations read afresh;
 * - `fail(409, { type: 'changed', current })` when the entity was written since the page read it, with the entity as it now is, and `fail(409, { type: 'changed', nominations })` when a nomination was;
 * - `fail(422, { type: 'nominationRefused', outcome, nominations })` for a nomination write the database refused for another reason;
 * - `fail(422, { type: 'refused', reason })` for a refusal the page explains;
 * - `fail(400 | 401 | 403 | 500, { type: 'error', error })` with a fixed text otherwise.
 *
 * A copied link and a revealed identifier are returned in that one answer only and are never logged.
 */

import { log, staticSettings } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ContestantAdminRefusal, LocalizedText, NominationAction, ServedEntityType } from '@openvaa/app-shared';
import type { Actions, RequestEvent } from './$types';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App contestant]';

/** The longest name or per-locale text the forms accept. */
const MAX_NAME_LENGTH = 200;

/** The longest address the forms accept, as the Edge Function's contract bounds it. */
const MAX_EMAIL_LENGTH = 254;

/** The largest portrait the upload accepts, in bytes. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** The portrait types the upload accepts. */
const IMAGE_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

/** The longest election symbol the database accepts. */
const MAX_SYMBOL_LENGTH = 50;

/** The most nominations one Confirm all sends, as the action RPC bounds a call. */
const MAX_CONFIRM_ALL = 1000;

/** The longest `nominations` field of a Confirm all, checked before it is parsed. */
const MAX_CONFIRM_ALL_LENGTH = 256 * 1024;

/** The locales a localized name is edited in. */
const LOCALES: ReadonlyArray<string> = staticSettings.supportedLocales.map(({ code }) => code);

/** The admin writer, its entity and its outcomes, as the writer declares them. */
type AdminWriter = ReturnType<typeof createAdminWriter>;
type AdminContestantEntity = Extract<Awaited<ReturnType<AdminWriter['getContestantEntity']>>, { type: 'ok' }>['entity'];
type AdminEntityChanges = Parameters<AdminWriter['updateEntity']>[2];
type AdminEntityUpdateOutcome = Awaited<ReturnType<AdminWriter['updateEntity']>>;
type ContestantLinkTarget = Parameters<AdminWriter['sendSignInLink']>[2];
type AdminNominationsOutcome = Awaited<ReturnType<AdminWriter['nominationActions']>>;
type FunctionRefusal = { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number };

/** Why a write was refused, as the page explains it: a refusal of the Edge Function or of an admin write RPC. */
type ContestantPageRefusal = ContestantAdminRefusal | 'invalid' | 'duplicate';

export async function load({ fetch, locals, params, parent }) {
  const { admitted } = await parent();
  if (!admitted) return { contestant: null };

  const type = entityTypeOf(params.entityType);
  const writer = createAdminWriter({ fetch, locals });
  const [entity, account, nominations, mayConfirm] = await Promise.all([
    writer.getContestantEntity(type, params.entityId),
    writer.getContestantAccount(type, params.entityId, getLocale()),
    readNominations(writer, type, params.entityId),
    writer.callerMayOnProject('nomination.confirm')
  ]);
  if (entity.type === 'not-found' || (account.type === 'refused' && account.reason === 'not-found'))
    error(404, 'Not found');
  if (entity.type !== 'ok' || account.type !== 'ok') {
    log.error(`${LOG_PREFIX} The contestant could not be read.`, { entity: entity.type, account: account.type });
    return { contestant: null, failed: true as const };
  }
  return {
    contestant: { type, entity: entity.entity, summary: account.summary },
    nominations,
    mayConfirm,
    locales: staticSettings.supportedLocales.map(({ code, name }) => ({ code, name }))
  };
}

export const actions = {
  saveFields: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const expectedVersion = versionOf(form);
    if (!expectedVersion) return badInput();

    const stored = await writer.getContestantEntity(type, id);
    if (stored.type === 'not-found') return refused('not-found');
    if (stored.type !== 'ok') return internalError('saveFields.read');
    if (stored.entity.version !== expectedVersion)
      return fail(409, { type: 'changed' as const, current: stored.entity });

    const changes = fieldChanges(stored.entity, form);
    if (changes === null) return badInput();
    if (Object.keys(changes).length === 0) return { type: 'saved' as const, version: stored.entity.version };
    return entityWriteAnswer(await writer.updateEntity(type, id, changes, expectedVersion), writer, type, id);
  },

  setConfirmed: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const expectedVersion = versionOf(form);
    const confirmed = booleanOf(form.get('confirmed'));
    if (!expectedVersion || confirmed === null) return badInput();
    return entityWriteAnswer(await writer.updateEntity(type, id, { confirmed }, expectedVersion), writer, type, id);
  },

  uploadImage: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const expectedVersion = versionOf(form);
    const file = form.get('image');
    if (!expectedVersion || !isAcceptedImage(file)) return badInput();
    return entityWriteAnswer(await writer.uploadEntityImage(type, id, file, expectedVersion), writer, type, id);
  },

  detach: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const userId = uuidOf(form.get('userId'));
    if (!userId) return badInput();
    const outcome = await writer.detachEditor(type, id, userId);
    if (outcome.type === 'ok') return { type: 'done' as const, notice: 'detached' as const };
    if (outcome.type === 'not-found') return refused('not-found');
    return rpcRefusal(outcome.type, 'detach');
  },

  createInvitation: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const email = emailOf(form.get('email'));
    if (!email) return badInput();
    const outcome = await writer.createInvitation(type, id, email);
    if (outcome.type === 'ok') return { type: 'done' as const, notice: 'invitationCreated' as const };
    if (outcome.type === 'duplicate') return refused('duplicate');
    return rpcRefusal(outcome.type, 'createInvitation');
  },

  replaceInvitation: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const invitationId = uuidOf(form.get('invitationId'));
    const rawEmail = form.get('email');
    const email = rawEmail === null || rawEmail === '' ? undefined : emailOf(rawEmail);
    if (!invitationId || email === null) return badInput();
    const outcome = await writer.replaceInvitation(type, id, invitationId, email === undefined ? {} : { email });
    if (outcome.type === 'ok')
      return { type: 'done' as const, notice: 'invitationReplaced' as const, code: outcome.code };
    return rpcRefusal(outcome.type, 'replaceInvitation');
  },

  changeAddress: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const userId = uuidOf(form.get('userId'));
    const email = emailOf(form.get('email'));
    if (!userId || !email) return badInput();
    const outcome = await writer.changeAddress(type, id, userId, email);
    if (outcome.type !== 'ok') return functionRefusal(outcome, 'changeAddress');
    return {
      type: 'done' as const,
      notice: outcome.auditFailed
        ? ('addressChangedAuditFailed' as const)
        : outcome.noticeFailed
          ? ('addressChangedNoticeFailed' as const)
          : ('addressChanged' as const)
    };
  },

  sendLink: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const linkTarget = linkTargetOf(form);
    if (!linkTarget) return badInput();
    const outcome = await writer.sendSignInLink(type, id, linkTarget);
    if (outcome.type !== 'ok') return functionRefusal(outcome, 'sendLink');
    return { type: 'done' as const, notice: 'linkSent' as const };
  },

  copyLink: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const linkTarget = linkTargetOf(form);
    if (!linkTarget) return badInput();
    const outcome = await writer.copySignInLink(type, id, linkTarget);
    if (outcome.type !== 'ok') return functionRefusal(outcome, 'copyLink');
    return { type: 'link' as const, link: outcome.link };
  },

  reveal: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const userId = uuidOf(form.get('userId'));
    if (!userId) return badInput();
    const outcome = await writer.revealIdentifier(type, id, userId);
    if (outcome.type !== 'ok') return functionRefusal(outcome, 'reveal');
    return { type: 'revealed' as const, userId, value: outcome.value };
  },

  setNominationConfirmed: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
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
  },

  saveNominationSymbol: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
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
  },

  confirmAllNominations: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
    const { type, id, writer } = target(event);
    const entries = confirmAllEntriesOf(form.get('nominations'));
    if (!entries) return badInput();
    const confirms: Array<NominationAction> = entries.map((entry) => ({ action: 'confirm', ...entry }));
    return nominationWriteAnswer(await writer.nominationActions(confirms), writer, type, id, 'nominationsConfirmed');
  }
} satisfies Actions;

/** The entity the URL names and a writer of this request's own. The params are already checked by the route's matchers. */
function target({ fetch, locals, params }: RequestEvent): {
  type: ServedEntityType;
  id: string;
  writer: AdminWriter;
} {
  return {
    type: entityTypeOf(params.entityType),
    id: params.entityId,
    writer: createAdminWriter({ fetch, locals })
  };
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
      if (current.type !== 'ok') return internalError('entity.reread');
      return fail(409, { type: 'changed' as const, current: current.entity });
    }
    case 'forbidden':
      return forbidden();
    case 'failure':
      return internalError('entity.write');
  }
}

/** The nominations of the entity for the panel, or null when they could not be read. */
async function readNominations(writer: AdminWriter, type: ServedEntityType, id: string) {
  const panel = await writer.getNominationPanel(type, id);
  return panel.type === 'ok' ? panel.nominations : null;
}

/**
 * The answer to a nomination write, with the nominations read afresh.
 *
 * Every row landed: `done` with the notice. Every row had changed: 409 `changed`. One row refused for another reason: 403 for `forbidden`, otherwise 422 with its outcome. Several rows, some of which landed or were refused differently: `partial` with every result.
 *
 * A call that recorded notices has them mailed; whether the mail goes out does not change the answer.
 */
async function nominationWriteAnswer(
  outcome: AdminNominationsOutcome,
  writer: AdminWriter,
  type: ServedEntityType,
  id: string,
  notice: 'nominationConfirmed' | 'nominationUnconfirmed' | 'symbolSaved' | 'nominationsConfirmed'
) {
  if (outcome.type === 'forbidden') return forbidden();
  if (outcome.type === 'bad-input') return badInput();
  if (outcome.type === 'failure') return internalError('nominationActions');

  if (outcome.batchId !== null) await mailOutcome(writer, outcome.batchId);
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

/** Mail the notices a nomination write recorded. A failed mail is logged and leaves the write standing. */
async function mailOutcome(writer: AdminWriter, batchId: string): Promise<void> {
  try {
    const sent = await writer.notifyOutcome(batchId);
    if (sent.type !== 'sent' || sent.failed > 0)
      log.error(`${LOG_PREFIX} An outcome notice was not sent.`, { batchId });
  } catch {
    log.error(`${LOG_PREFIX} An outcome notice was not sent.`, { batchId });
  }
}

/** The answer to a `contestant-admin` operation that did not succeed. A 403 from the function is a refusal for the caller. */
function functionRefusal(outcome: FunctionRefusal, call: string) {
  if (outcome.type === 'refused') return refused(outcome.reason);
  if (outcome.status === 401 || outcome.status === 403) return forbidden();
  return internalError(call);
}

/** The answer to an admin write RPC's refusal. */
function rpcRefusal(type: 'forbidden' | 'invalid' | 'failure', call: string) {
  if (type === 'forbidden') return forbidden();
  if (type === 'invalid') return refused('invalid');
  return internalError(call);
}

function refused(reason: ContestantPageRefusal) {
  return fail(422, { type: 'refused' as const, reason });
}

function forbidden() {
  return fail(403, { type: 'error' as const, error: 'Administrator access required' });
}

function badInput() {
  return fail(400, { type: 'error' as const, error: 'Invalid input' });
}

function internalError(call: string) {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return fail(500, { type: 'error' as const, error: 'Internal server error' });
}

/** The entity type param, which the route's matcher has already admitted. */
function entityTypeOf(param: string): ServedEntityType {
  if (!isServedEntityType(param)) error(404, 'Not found');
  return param;
}

/** The version the form was loaded with, as received, or null when absent or blank. */
function versionOf(form: FormData, field = 'expectedVersion'): string | null {
  const value = form.get(field);
  return typeof value === 'string' && value.trim() !== '' ? value : null;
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
  if (typeof value !== 'string' || value.length > MAX_CONFIRM_ALL_LENGTH) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > MAX_CONFIRM_ALL) return null;
  const entries: Array<{ id: string; version: string }> = [];
  const seen = new Set<string>();
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null;
    const keys = Object.keys(entry);
    if (keys.length !== 2 || !keys.includes('id') || !keys.includes('version')) return null;
    const { id, version } = entry as Record<string, unknown>;
    if (!isCanonicalUuid(id) || typeof version !== 'string' || version.trim() === '') return null;
    const key = id.toLowerCase();
    if (seen.has(key)) return null;
    seen.add(key);
    entries.push({ id, version });
  }
  return entries;
}

function isAcceptedImage(value: FormDataEntryValue | null): value is File {
  return value instanceof File && IMAGE_TYPES.has(value.type) && value.size > 0 && value.size <= MAX_IMAGE_BYTES;
}

/** A required, bounded person name, trimmed, or null. */
function nameOf(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name === '' || name.length > MAX_NAME_LENGTH ? null : name;
}

/**
 * The per-locale texts of one localized column, from the inputs named `<column>.<locale>`. Only supported locales are read.
 * @returns The texts, or null when a text is longer than a name may be.
 */
function localizedInputs(form: FormData, column: string): Record<string, string> | null {
  const texts: Record<string, string> = {};
  for (const locale of LOCALES) {
    const value = form.get(`${column}.${locale}`);
    if (value === null) continue;
    if (typeof value !== 'string' || value.length > MAX_NAME_LENGTH) return null;
    texts[locale] = value;
  }
  return texts;
}

/**
 * The columns a fields form changes, merged over the stored entity: only a column whose value differs from the stored one is included.
 * @returns The changes, or null for input the page does not accept, an organization's name included that would be left with no text.
 */
function fieldChanges(stored: AdminContestantEntity, form: FormData): AdminEntityChanges | null {
  const changes: AdminEntityChanges = {};

  const shortNameInputs = localizedInputs(form, 'short_name');
  if (!shortNameInputs) return null;
  const shortName = mergeLocalizedField(stored.shortName, shortNameInputs, LOCALES);
  if (!sameLocalized(shortName, stored.shortName)) changes.short_name = shortName;

  if (stored.entityType === 'candidate') {
    const firstName = nameOf(form.get('first_name'));
    const lastName = nameOf(form.get('last_name'));
    if (!firstName || !lastName) return null;
    if (firstName !== stored.firstName) changes.first_name = firstName;
    if (lastName !== stored.lastName) changes.last_name = lastName;
    return changes;
  }

  const nameInputs = localizedInputs(form, 'name');
  if (!nameInputs) return null;
  const name = mergeLocalizedField(stored.name, nameInputs, LOCALES);
  if (name === null) return null;
  if (!sameLocalized(name, stored.name)) changes.name = name;
  return changes;
}

/** Whether two localized values hold the same texts. */
function sameLocalized(a: LocalizedText | null, b: LocalizedText | null): boolean {
  if (a === null || b === null) return a === b;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}
