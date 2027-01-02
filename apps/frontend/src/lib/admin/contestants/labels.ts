import { actionRefusal, refusalReason } from '#lib/admin/utils/actionRefusal.ts';
import { isKeyOf } from '#lib/admin/utils/isKeyOf.ts';
import type {
  ContestantAccountState,
  ContestantAdminRefusal,
  ContestantAuditAction,
  ContestantLastSignIn,
  ContestantLinkMail,
  ContestantUnanswered
} from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { CommandResult } from '#lib/commands/index.ts';
import type { IconName } from '#lib/components/icon/index.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The message keys of the contestant page, for the values its data carries in their hyphenated or dotted form.
 */

/** Why a write on the contestant page was refused: a refusal of the Edge Function, those of a mass mail aside, or of an admin write RPC, `mode` being a way of registering that the project does not allow, a fields save that would leave a required name empty, or an image the project's account has no room for. */
export type ContestantPageRefusal =
  | Exclude<ContestantAdminRefusal, 'not-ready' | 'changed' | 'empty' | 'limit' | 'inactive'>
  | 'invalid'
  | 'duplicate'
  | 'mode'
  | 'name-missing'
  | 'storage-full';

/** The message of each refusal. */
export const REFUSAL_KEYS: Readonly<Record<ContestantPageRefusal, TranslationKey>> = {
  'in-use': 'adminApp.contestants.refusals.inUse',
  placeholder: 'adminApp.contestants.refusals.placeholderAddress',
  privileged: 'adminApp.contestants.refusals.privileged',
  suspended: 'adminApp.contestants.refusals.suspended',
  throttled: 'adminApp.contestants.refusals.throttled',
  'no-address': 'adminApp.contestants.refusals.noAddress',
  'not-found': 'adminApp.contestants.refusals.notFound',
  invalid: 'adminApp.contestants.refusals.invalid',
  duplicate: 'adminApp.contestants.refusals.duplicate',
  mode: 'adminApp.invitations.modeRefused',
  'name-missing': 'adminApp.contestants.fields.nameMissing',
  'storage-full': 'adminApp.common.storageFull'
};

/** The label of each account state. */
export const ACCOUNT_STATE_KEYS: Readonly<Record<ContestantAccountState, TranslationKey>> = {
  none: 'adminApp.contestants.states.none',
  invited: 'adminApp.contestants.states.invited',
  email: 'adminApp.contestants.states.email',
  'identity-provider': 'adminApp.contestants.states.identityProvider'
};

/** The icon of each account state. */
export const ACCOUNT_STATE_ICONS: Readonly<Record<ContestantAccountState, IconName>> = {
  none: 'uncheckAll',
  invited: 'mail',
  email: 'profile',
  'identity-provider': 'login'
};

/** The label of each time since the last sign-in that the list is filtered by. */
export const LAST_SIGN_IN_KEYS: Readonly<Record<ContestantLastSignIn, TranslationKey>> = {
  never: 'adminApp.contestants.account.neverSignedIn',
  'last-7-days': 'adminApp.contestants.filters.lastSignIns.last7Days',
  'over-7-days': 'adminApp.contestants.filters.lastSignIns.over7Days',
  'over-30-days': 'adminApp.contestants.filters.lastSignIns.over30Days'
};

/** The label of each number of unanswered opinion questions that the list is filtered by. */
export const UNANSWERED_KEYS: Readonly<Record<ContestantUnanswered, TranslationKey>> = {
  any: 'adminApp.contestants.filters.unansweredCounts.any',
  all: 'adminApp.contestants.filters.unansweredCounts.all'
};

/** What each kind of link is called: on the buttons that send and copy one, beside a copied one, and once it was sent, to the contestant named with `sentTo`. */
export const LINK_KEYS: Readonly<
  Record<ContestantLinkMail, Record<'send' | 'copy' | 'label' | 'warning' | 'sent' | 'sentTo', TranslationKey>>
> = {
  recovery: {
    send: 'adminApp.contestants.actions.sendReset',
    copy: 'adminApp.contestants.actions.copyReset',
    label: 'adminApp.contestants.dialogs.copyLink.resetLabel',
    warning: 'adminApp.contestants.dialogs.copyLink.resetBody',
    sent: 'adminApp.contestants.notices.resetSent',
    sentTo: 'adminApp.contestants.links.resetSentTo'
  },
  'sign-in': {
    send: 'adminApp.contestants.actions.sendLink',
    copy: 'adminApp.contestants.actions.copyLink',
    label: 'adminApp.contestants.dialogs.copyLink.label',
    warning: 'adminApp.contestants.dialogs.copyLink.body',
    sent: 'adminApp.contestants.notices.linkSent',
    sentTo: 'adminApp.contestants.links.sentTo'
  }
};

/** The label of each audit action. A nomination merge or delete is labelled here as done on a party; `ALLIANCE_ACTION_KEYS` labels it on an alliance. */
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
  'invitation.announce': 'adminApp.contestants.history.actions.invitationAnnounce',
  'invitation.create': 'adminApp.contestants.history.actions.invitationCreate',
  'mail.send': 'adminApp.contestants.history.actions.mailSend',
  'editor.detach': 'adminApp.contestants.history.actions.editorDetach',
  'editor.second_factor_remove': 'adminApp.contestants.history.actions.editorSecondFactorRemove',
  'identifier.reveal': 'adminApp.contestants.history.actions.identifierReveal',
  'answers.write': 'adminApp.contestants.history.actions.answersWrite',
  'nominations.write': 'adminApp.contestants.history.actions.nominationsWrite',
  'profile.write': 'adminApp.contestants.history.actions.profileWrite',
  'nomination.confirm': 'adminApp.contestants.history.actions.nominationConfirm',
  'nomination.unconfirm': 'adminApp.contestants.history.actions.nominationUnconfirm',
  'nomination.symbol': 'adminApp.contestants.history.actions.nominationSymbol',
  'nomination.parent': 'adminApp.contestants.history.actions.nominationParent',
  'nomination.merge': 'adminApp.contestants.history.actions.nominationMergeParty',
  'nomination.delete': 'adminApp.contestants.history.actions.nominationDeleteParty',
  'entity.create': 'adminApp.contestants.history.actions.entityCreate',
  'entity.delete': 'adminApp.contestants.history.actions.entityDelete',
  'name.approve': 'adminApp.contestants.history.actions.nameApprove',
  'name.reject': 'adminApp.contestants.history.actions.nameReject'
};

/** The labels of the actions whose wording names the entity's type, for an entry recorded on an alliance. */
export const ALLIANCE_ACTION_KEYS: Readonly<Partial<Record<ContestantAuditAction, TranslationKey>>> = {
  'nomination.merge': 'adminApp.contestants.history.actions.nominationMergeAlliance',
  'nomination.delete': 'adminApp.contestants.history.actions.nominationDeleteAlliance'
};

/** The labels of the link actions when the link was a password reset. */
export const RESET_ACTION_KEYS: Readonly<Partial<Record<ContestantAuditAction, TranslationKey>>> = {
  'link.send': 'adminApp.contestants.history.actions.resetSend',
  'link.copy': 'adminApp.contestants.history.actions.resetCopy'
};

/** The label of each entity column an audit entry can name. */
export const FIELD_KEYS: Readonly<Record<string, TranslationKey>> = {
  first_name: 'common.firstName',
  last_name: 'common.lastName',
  name: 'common.name',
  short_name: 'common.shortName',
  image: 'adminApp.contestants.history.fields.image',
  color: 'common.color',
  info: 'adminApp.structure.fields.info',
  sort_order: 'adminApp.structure.fields.position',
  subtype: 'adminApp.import.changes.fields.subtype',
  custom_data: 'adminApp.import.changes.fields.customData',
  organization_id: 'adminApp.entities.fields.organization',
  external_id: 'adminApp.collections.editor.externalId'
};

/**
 * The message key of a refusal reason, or of the generic failure for a value that is none.
 * @param reason - The reason as a Command answered it.
 * @returns The key.
 */
export function refusalKey(reason: unknown): TranslationKey {
  return typeof reason === 'string' && isKeyOf(REFUSAL_KEYS, reason)
    ? REFUSAL_KEYS[reason]
    : 'adminApp.contestants.refusals.failure';
}

/**
 * The message key that says why a Command on contestants did not do what it was asked.
 * @param result - The Command's result.
 * @returns The key.
 */
export function commandProblem(result: CommandResult<unknown, unknown>): TranslationKey {
  if (actionRefusal(result) === 'forbidden') return 'adminApp.contestants.refusals.forbidden';
  return refusalKey(refusalReason(result));
}

/**
 * The label key of an audit action, or `undefined` for an action this list does not know.
 * @param action - The action as the history carries it.
 * @param entityType - The type of the entity the entry was recorded on.
 * @param details - The entry's details, whose `link` is the kind of link of a link action.
 * @returns The key, or `undefined`.
 */
export function historyActionKey(
  action: string,
  entityType: EntityType,
  details: Readonly<Record<string, unknown>> = {}
): TranslationKey | undefined {
  if (!isKeyOf(HISTORY_ACTION_KEYS, action)) return undefined;
  return (
    (details.link === 'recovery' ? RESET_ACTION_KEYS[action] : undefined) ??
    (entityType === 'alliance' ? ALLIANCE_ACTION_KEYS[action] : undefined) ??
    HISTORY_ACTION_KEYS[action]
  );
}
