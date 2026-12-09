import type { ContestantAdminRefusal, ContestantAuditAction } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

/**
 * The message keys of the contestant page, for the values its data carries in their hyphenated or dotted form.
 */

/** Why a write on the contestant page was refused: a refusal of the Edge Function or of an admin write RPC. */
export type ContestantPageRefusal = ContestantAdminRefusal | 'invalid' | 'duplicate';

/** The message of each refusal. */
export const REFUSAL_KEYS: Readonly<Record<ContestantPageRefusal, TranslationKey>> = {
  taken: 'adminApp.contestants.refusals.taken',
  placeholder: 'adminApp.contestants.refusals.placeholder',
  privileged: 'adminApp.contestants.refusals.privileged',
  throttled: 'adminApp.contestants.refusals.throttled',
  'no-address': 'adminApp.contestants.refusals.noAddress',
  'not-found': 'adminApp.contestants.refusals.notFound',
  invalid: 'adminApp.contestants.refusals.invalid',
  duplicate: 'adminApp.contestants.refusals.duplicate'
};

/** The label of each audit action. */
export const HISTORY_ACTION_KEYS: Readonly<Record<ContestantAuditAction, TranslationKey>> = {
  'entity.update': 'adminApp.contestants.history.actions.entityUpdate',
  'entity.confirm': 'adminApp.contestants.history.actions.entityConfirm',
  'entity.unconfirm': 'adminApp.contestants.history.actions.entityUnconfirm',
  'entity.image': 'adminApp.contestants.history.actions.entityImage',
  'address.change': 'adminApp.contestants.history.actions.addressChange',
  'link.send': 'adminApp.contestants.history.actions.linkSend',
  'link.copy': 'adminApp.contestants.history.actions.linkCopy',
  'invitation.reissue': 'adminApp.contestants.history.actions.invitationReissue',
  'invitation.address': 'adminApp.contestants.history.actions.invitationAddress',
  'invitation.create': 'adminApp.contestants.history.actions.invitationCreate',
  'editor.detach': 'adminApp.contestants.history.actions.editorDetach',
  'identifier.reveal': 'adminApp.contestants.history.actions.identifierReveal',
  'answers.write': 'adminApp.contestants.history.actions.answersWrite',
  'nominations.write': 'adminApp.contestants.history.actions.nominationsWrite',
  'profile.write': 'adminApp.contestants.history.actions.profileWrite',
  'nomination.confirm': 'adminApp.contestants.history.actions.nominationConfirm',
  'nomination.unconfirm': 'adminApp.contestants.history.actions.nominationUnconfirm',
  'nomination.symbol': 'adminApp.contestants.history.actions.nominationSymbol',
  'nomination.parent': 'adminApp.contestants.history.actions.nominationParent',
  'nomination.merge': 'adminApp.contestants.history.actions.nominationMerge',
  'nomination.delete': 'adminApp.contestants.history.actions.nominationDelete',
  'entity.create': 'adminApp.contestants.history.actions.entityCreate',
  'name.reject': 'adminApp.contestants.history.actions.nameReject'
};

/** The label of each entity column an audit entry can name. */
export const FIELD_KEYS: Readonly<Record<string, TranslationKey>> = {
  first_name: 'adminApp.contestants.fields.firstName',
  last_name: 'adminApp.contestants.fields.lastName',
  name: 'adminApp.contestants.fields.name',
  short_name: 'adminApp.contestants.fields.shortName',
  image: 'adminApp.contestants.fields.image',
  color: 'adminApp.contestants.fields.color'
};

/**
 * The message key of a refusal reason, or of the generic failure for a value that is none.
 * @param reason - The reason as an action answered it.
 * @returns The key.
 */
export function refusalKey(reason: unknown): TranslationKey {
  return typeof reason === 'string' && isKeyOf(REFUSAL_KEYS, reason)
    ? REFUSAL_KEYS[reason]
    : 'adminApp.contestants.refusals.failure';
}

/**
 * The label key of an audit action, or `undefined` for an action this list does not know.
 * @param action - The action as the history carries it.
 * @returns The key, or `undefined`.
 */
export function historyActionKey(action: string): TranslationKey | undefined {
  return isKeyOf(HISTORY_ACTION_KEYS, action) ? HISTORY_ACTION_KEYS[action] : undefined;
}

/** Whether `key` is an own key of `record`, so a name every object inherits is none. */
function isKeyOf<TRecord extends object>(record: TRecord, key: string): key is Extract<keyof TRecord, string> {
  return Object.hasOwn(record, key);
}
