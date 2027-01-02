import type {
  EntityNames,
  EntityNotices,
  LocalizedAnswer,
  LocalizedString,
  QuestionArguments,
  QuestionInfoSection,
  ServedEntityType,
  TermDefinition
} from '@openvaa/app-shared';
import type { Id, Serializable } from '@openvaa/core';
import type { AllianceData, CandidateData, Colors, EntityType, Image, OrganizationData } from '@openvaa/data';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { GrantClaim } from '#lib/auth/roles.ts';
import type { AddressState } from '#lib/contestant/utils/identityProviderAccount.ts';
import type { JobInfo, JobMessage, JobStatus, PastJobStatus } from '#lib/server/admin/jobs/jobInfo.type.ts';
import type { IdentityProviderRegistrationResult } from '#lib/server/contestant/identityProviderRegistration.ts';
import type { DataApiActionResult } from './actionResult.type';

/**
 * The `DataWriter` interface defines the core app API calls for writing data to the backen, authenticating, and functions requiring authentication.
 */
export interface DataWriter {
  ////////////////////////////////////////////////////////////////////
  // Invitations
  ////////////////////////////////////////////////////////////////////

  /**
   * Ask whether an invitation code of the project this adapter serves is valid, used or unknown. The caller needs no session. The answer says nothing else about the invitation or about whoever claimed it.
   * @param code - The code as typed.
   * @returns A `Promise` resolving to the status.
   * @throws An error if the check cannot be made or its answer does not have the expected shape.
   */
  checkInvitationCode: (opts: { code: string }) => DWReturnType<InvitationCodeStatus>;
  /**
   * Ask for a sign-in link to be mailed, in the project this adapter serves. The caller needs no session. The backend answers every request alike, whether or not a mail is sent, so a success says only that the request was received.
   * @param email - The address to mail. Ignored when `code` names a used code, whose mail goes to the address of whoever claimed it.
   * @param code - An invitation code. At least one of `email` and `code` is given.
   * @param locale - The locale the mail is written in and its link leads to.
   * @returns A `Promise` resolving to an `DataApiActionResult` object.
   * @throws An error if the request cannot be made or its answer does not have the expected shape.
   */
  requestSignInLink: (opts: RequestSignInLinkOptions) => DWReturnType<DataApiActionResult>;
  /**
   * Ask for a password-recovery link to be mailed, in the project this adapter serves. The caller needs no session. The backend answers every request alike, so a success says only that the request was received: it never tells whether the address has an account, nor whether a mail is sent.
   * @param email - The address to mail.
   * @param locale - The locale the mail is written in and its link leads to.
   * @returns A `Promise` resolving to an `DataApiActionResult` object.
   * @throws An error if the request cannot be made or its answer does not have the expected shape.
   */
  requestPasswordRecovery: (opts: RequestPasswordRecoveryOptions) => DWReturnType<DataApiActionResult>;
  /**
   * Ask, as the signed-in user, for an address the user typed to be proved, in the project this adapter serves. Only an account an identity provider made that has no proved address may ask: the backend mails the address a link, and the address becomes the account's only when that link is opened. The call carries the session of the client it is made on.
   * @param email - The address the user typed.
   * @param locale - The locale the mail is written in and its link leads to.
   * @returns A `Promise` resolving to an {@link AddressConfirmationResult}. A refused session, any other answer and a failed call all resolve to `refused`.
   */
  requestAddressConfirmation: (opts: RequestAddressConfirmationOptions) => Promise<AddressConfirmationResult>;
  /**
   * Post, as the signed-in user, one intent to the endpoint an identity-provider account saves its details through: `save` the identity's own party's names and the address the user typed, `resend` the link of the address awaiting proof, or `acknowledge` the notice shown once after the identity provider found the account. The call carries the session of the client it is made on.
   *
   * Never rejects: a failed request and an answer without a result are logged without their content and resolve to `undefined`.
   * @param opts - The intent and what it carries.
   * @returns A `Promise` resolving to the endpoint's result, or to `undefined` when it gave none.
   */
  registerIdentityProviderAccount: (
    opts: RegisterIdentityProviderAccountOptions
  ) => Promise<IdentityProviderRegistrationResult | undefined>;
  /**
   * Sign in the user who claimed an invitation code, with that code and their password, in the project this adapter serves. The session is established on this adapter's own client, so on the server its cookies are written to the response of the request that client belongs to. No token is returned.
   * @param code - The code as typed.
   * @param password - The user’s password.
   * @returns A `Promise` resolving to an `DataApiActionResult` object: a success when a session was established, and a failure for an unknown code, a wrong password and every other refusal, which the backend does not tell apart.
   * @throws An error if the request cannot be made, its answer does not have the expected shape, or the session cannot be established.
   */
  signInWithInvitationCode: (opts: { code: string; password: string }) => DWReturnType<DataApiActionResult>;
  /**
   * Turn the signed-in user’s open invitations in the project this adapter serves into grants. The backend decides whose invitations they are from the session alone: the call names the project and nothing that identifies a user. A grant written here is not in the session’s access token until the session is refreshed.
   * @returns A `Promise` resolving to the grants written, the promises left open and whether the user has a password.
   * @throws An error if the claim fails or its answer does not have the expected shape. A failed claim is never reported as an empty one.
   */
  claimInvitations: () => DWReturnType<InvitationClaimResult>;
  /**
   * Turn the signed-in user’s open invitations to administer a project into grants, in every project of the deployment. For a request that names no project, so it is available on a writer with none. An invitation to a candidate or an organization stays open. The backend decides whose invitations they are from the session alone, and a grant written here is not in the session’s access token until the session is refreshed.
   * @returns A `Promise` resolving to the grants written and the promises left open.
   * @throws An error if the claim fails or its answer does not have the expected shape.
   */
  claimAdminInvitations: () => DWReturnType<InvitationClaimResult>;

  ////////////////////////////////////////////////////////////////////
  // Logging in and out
  ////////////////////////////////////////////////////////////////////

  /**
   * Logout a user from both the frontend and the backend.
   * @returns A `Promise` resolving to an `DataApiActionResult` object.
   */
  logout: () => DWReturnType<DataApiActionResult>;
  /**
   * Logout a user from the backend only.
   * This is mostly used by the login server api route to undo a login attempt.
   * @returns A `Promise` resolving to an `DataApiActionResult` object.
   */
  backendLogout: () => DWReturnType<DataApiActionResult>;
  /**
   * Get the basic data for a user, mostly their username, email, and preferred locale. Every call also reads whether the user's account has a password, and the call rejects when that cannot be read: a failed read of it is never answered as a value.
   * @returns A `Promise` resolving to a `BasicUserData` object.
   */
  getBasicUserData: () => DWReturnType<BasicUserData>;
  /**
   * Read the signed-in user's grants that reach the project this adapter serves: a project grant on it, an entity grant on one of its entities, any global grant and an account grant on its account, whatever the role. The app-entry gates decide on these, because the session's token lists the user's grants in every project and does not say which project an account or an entity belongs to. It decides no authority: the database's policies do.
   * @returns A `Promise` resolving to the grants, under the app's names, as the app reads those of the token. A user with no such grant resolves to an empty array.
   * @throws An error if the grants cannot be read. A failed read is never reported as an empty list.
   */
  getProjectGrants: () => DWReturnType<Array<GrantClaim>>;
  /**
   * Whether the Voter App of the project this adapter serves is open to everybody, as the database's read rules decide it for a visitor without a preview link: the project's own switch, its status and its plan's time.
   * @returns A `Promise` resolving to `true` when a visitor with no session reads the project.
   * @throws An error if the answer cannot be read.
   */
  isOpenWithoutPreview: () => DWReturnType<boolean>;
  /**
   * Whether the request carries a preview link of the project this adapter serves that still works.
   * @returns A `Promise` resolving to `true` for such a request.
   * @throws An error if the answer cannot be read.
   */
  previewsByLink: () => DWReturnType<boolean>;
  /**
   * Count one opening of a preview link.
   * @param secret - The link's secret.
   * @returns A `Promise` resolving to when the link runs out, or to `null` for a secret that names no link of this adapter's project and for a link that has run out or has been opened too often.
   * @throws An error if the answer cannot be read.
   */
  openPreviewLink: (secret: string) => DWReturnType<Date | null>;
  /**
   * Subscribe to the sign-outs this adapter's client reports: one this document makes, in a browser one another tab of the same browser makes, which the client is told of, and one the client makes by itself when it finds the session gone or a refresh refused. Every writer of a tab is built on the tab's one client, so a subscription made through any of them hears every sign-out of the tab.
   * @param handler - Called once for each sign-out, with where it was made. It is called while the client reports the sign-out, so it must return at once and must not wait for the client.
   * @returns The function that ends the subscription.
   */
  onSignOut: (handler: (origin: SignOutOrigin) => void) => () => void;

  ////////////////////////////////////////////////////////////////////
  // Password handling
  ////////////////////////////////////////////////////////////////////

  /**
   * Change a user’s password. A session that began with a password must give the current one; a session a mailed link began needs none.
   * @param password - The new password.
   * @param currentPassword - The password the account has now.
   * @returns A `Promise` resolving to a {@link SetPasswordResult}: `success`, `refused` with its `reason` when the current password is missing or wrong, or `failure`.
   */
  setPassword: (opts: SetPasswordOptions) => DWReturnType<SetPasswordResult>;

  /**
   * Delete the signed-in user's own account with what is stored with it. Refused for an account that administers anything.
   * @returns A `Promise` resolving to a success, or to a failure when the account may not delete itself.
   */
  deleteAccount: () => DWReturnType<DataApiActionResult>;

  ////////////////////////////////////////////////////////////////////
  // Second factor
  ////////////////////////////////////////////////////////////////////

  /**
   * Whether the signed-in account has a second factor, whether this session owes one and whether the deployment requires one of the account.
   * @param opts.contestant - Also answer what the project asks of its contestants, as the `contestant` member.
   * @returns The state, as the database answers it for the caller alone.
   */
  getSecondFactor: (opts?: { contestant?: boolean }) => DWReturnType<SecondFactorState>;
  /**
   * Start setting up an authenticator app for the signed-in account. A set-up that was started and never confirmed is discarded first.
   * @returns What the app is given: a QR code and the same secret as text.
   */
  enrollSecondFactor: () => DWReturnType<SecondFactorEnrollment>;
  /**
   * Confirm a code of the account's authenticator app. A right code makes the session one that gave a second factor.
   * @param code - The code the app shows.
   * @param factorId - The factor a set-up started; the account's verified factor when left out.
   * @returns `success`, or `failure` with its `reason`: `wrong` for a code that is wrong or too old, `throttled` after too many of them.
   */
  verifySecondFactor: (opts: { code: string; factorId?: string }) => DWReturnType<SecondFactorVerifyResult>;
  /**
   * Remove the account's second factor. Only a session that gave it may.
   * @returns A `Promise` resolving to an `DataApiActionResult` object.
   */
  removeSecondFactor: () => DWReturnType<DataApiActionResult>;

  ////////////////////////////////////////////////////////////////////
  // Terms of use
  ////////////////////////////////////////////////////////////////////

  /**
   * Record the signed-in user’s acceptance of the terms of use for the project this adapter serves. Authorisation comes from the caller’s active session. Recording an acceptance that already exists is not an error and leaves the earlier one as it is.
   * @returns A `Promise` resolving to an `DataApiActionResult` object.
   */
  acceptTermsOfUse: () => DWReturnType<DataApiActionResult>;

  ////////////////////////////////////////////////////////////////////
  // Getting data owned by the user
  ////////////////////////////////////////////////////////////////////

  /**
   * List the entities the signed-in user edits in the project this adapter serves, of every entity type the application can serve. Authorisation comes from the caller’s active session.
   * @param locale - The locale the entities’ localized values are translated to.
   * @returns A `Promise` resolving to the entities, in the order the backend listed them. A user who edits nothing resolves to an empty array.
   * @throws An error if the list cannot be read or does not have the expected shape. A failed read is never reported as an empty list.
   */
  getUserEntities: (opts?: GetUserEntitiesOptions) => DWReturnType<Array<UserEntity>>;

  /**
   * Get the editable data of one entity the signed-in user edits, or administers through the project, in the project this adapter serves.
   * @param type - The type of the entity.
   * @param id - The id of the entity.
   * @param loadNominations - If `true`, the entity’s nominations are also loaded. When updating the user data after initial load, nominations need not be reloaded.
   * @param locale - The locale the entity’s localized properties and the names in its nominations are translated to. Its answers are left untranslated.
   * @returns A `Promise` resolving to the entity’s user data, or to `undefined` when the backend holds no such entity for this user or refuses the user its nominations.
   * @throws An error if a read fails or its answer does not have the expected shape. A failed read is never reported as `undefined`, and a failed or refused nominations read never as an empty list.
   */
  getEntityUserData: <TNominations extends boolean | undefined>(
    opts: GetEntityUserDataOptions<TNominations>
  ) => DWReturnType<EntityUserData<TNominations> | undefined>;

  /**
   * List the entities one of an entity's nominations may be placed under, in the project this adapter serves: the organizations for a candidate, the alliances for an organization. The entity is one the signed-in user edits or administers through the project.
   * @param target.type - The type of the entity whose nominations are being edited.
   * @param target.id - The id of that entity.
   * @param contests - The contests to say of each option whether it is nominated there.
   * @param locale - The locale the options' names are translated to.
   * @returns A `Promise` resolving to the options, each an entity in the form a `DataRoot` is given entities in with the contests it is nominated at, or to `undefined` when the backend refuses the read. A project that lists nothing the entity may be placed under resolves to an empty array.
   * @throws An error if the target has no id, if `contests` is not a list, or if the read fails or its answer does not have the expected shape. A failed or refused read is never reported as an empty list.
   */
  getNominationParentOptions: (
    opts: GetNominationParentOptionsOptions
  ) => DWReturnType<Array<NominationParentOption> | undefined>;

  /**
   * Ask an administrator to change the names of a confirmed entity the signed-in user edits, in the project this adapter serves. The request replaces the entity's pending one and writes no entity row.
   * @param type - The type of the entity, a candidate or an organization.
   * @param id - The id of the entity.
   * @param names - A candidate's `{ first_name, last_name }`, an organization's localized `{ name, short_name? }`, `short_name` null to ask for it to be cleared.
   * @returns A `Promise` resolving to `success` with the request's id and version; `locked` while the project's contestant editing is locked; `notConfirmed` for an entity whose names its editor changes directly; `forbidden` for a caller who does not edit the entity; or a failure.
   */
  requestNameChange: (opts: RequestNameChangeOptions) => DWReturnType<RequestNameChangeResult>;

  /**
   * Read an entity's pending name request and its undismissed decided notices, in the project this adapter serves.
   * @param type - The type of the entity.
   * @param id - The id of the entity.
   * @returns A `Promise` resolving to the notices (`{ pending: null, notices: [] }` for a caller who may read none of the entity's rows).
   * @throws An error if the read fails or its answer does not have the expected shape.
   */
  getNotices: (opts: GetNoticesOptions) => DWReturnType<EntityNotices>;

  /**
   * Dismiss one decided notice of an entity the signed-in user edits.
   * @param requestId - The notice's id.
   * @returns A `Promise` resolving to `success`, or a failure for a refused or failed write.
   */
  dismissNotice: (requestId: Id) => DWReturnType<DismissNoticeResult>;

  ////////////////////////////////////////////////////////////////////
  // Setting data owned by the user NB. Every answer and property write carries the version of the entity row it was built on and resolves to `changed`, storing nothing, when the row has been written since. The answer setters (`updateAnswers`/`overwriteAnswers`) return only the updated `LocalizedAnswers` map for synchronization with the row's new version, or `unverified` when the write succeeded but its read-back could not be validated, while the property setter (`updateEntityProperties`) returns the properties it wrote and no others with the new version, or says that a changed name was refused, and the nominations setter (`setEntityNominations`) returns the counts of what it stored, or says which of five named refusals it met.
  ////////////////////////////////////////////////////////////////////

  /**
   * Update the `answers` of an entity owned by the user, replacing any existing answers. Answers with `null` values are removed.
   * @param target.type - The type of the entity.
   * @param target.id - The id of the entity.
   * @param answers - A `LocalizedAnswers` object containing the answers to update.
   * @param expectedVersion - The version of the entity row the answers were edited on, as `getEntityUserData` or the previous write gave it.
   * @returns A `Promise` resolving to a {@link SetAnswersResult}: `saved` with the updated `LocalizedAnswers` for the entity and the row's new version; `unverified` when the write succeeded but its read-back could not be validated, with the new version when the reply held one; `changed` when the row has been written since `expectedVersion`; `questionsChanged` when an answer is to a question made a draft since the questions were read; `answerOutsideLimit` when an answer is outside a limit of its question; `answersLocked` when the project's answers are locked; `storageFull` when the project's account has no room for a file of the write; or `fileTooLarge` when a file of the write is larger than its question takes. Nothing was stored unless the write was saved.
   * @throws An error when the write fails for any other reason.
   */
  updateAnswers: (opts: SetAnswersOptions) => DWReturnType<SetAnswersResult>;
  /**
   * Overwrite the whole `answers` property of an entity owned by the user.
   * @param target.type - The type of the entity.
   * @param target.id - The id of the entity.
   * @param answers - A `LocalizedAnswers` object containing the new `answers`.
   * @param expectedVersion - The version of the entity row the answers were edited on, as `getEntityUserData` or the previous write gave it.
   * @returns A `Promise` resolving to a {@link SetAnswersResult}: `saved` with the updated `LocalizedAnswers` for the entity and the row's new version; `unverified` when the write succeeded but its read-back could not be validated, with the new version when the reply held one; `changed` when the row has been written since `expectedVersion`; `questionsChanged` when an answer is to a question made a draft since the questions were read; `answerOutsideLimit` when an answer is outside a limit of its question; `answersLocked` when the project's answers are locked; `storageFull` when the project's account has no room for a file of the write; or `fileTooLarge` when a file of the write is larger than its question takes. Nothing was stored unless the write was saved.
   * @throws An error when the write fails for any other reason.
   */
  overwriteAnswers: (opts: SetAnswersOptions) => DWReturnType<SetAnswersResult>;
  /**
   * Update editable properties of an entity owned by the user. The properties given are written and no others, so the call carries the properties that changed.
   * @param target.type - The type of the entity.
   * @param target.id - The id of the entity.
   * @param properties - The properties to store, of the entity's own type: {@link CandidateEditableProps} or {@link OrganizationEditableProps}, with an image as a {@link WrittenImage}.
   * @param locale - The locale the written names are translated to in the result, as `getEntityUserData` translates them.
   * @param expectedVersion - The version of the entity row the properties were edited on, as `getEntityUserData` or the previous write gave it.
   * @returns A `Promise` resolving to an {@link UpdateEntityPropertiesResult}: the properties as stored with the row's new version; the name-refused result when the backend refuses a changed name because the entity has been confirmed; `changed` when the row has been written since `expectedVersion`; `answersLocked` when the project's answers are locked; `storageFull` when the project's account has no room for the image; or `fileTooLarge` when the image is larger than the field takes. Nothing of the call was stored unless it was saved.
   * @throws An error if no property is given, if `properties.image` is neither `null` nor carries a file, if a property does not belong to the entity's type, if a value does not have the form its property is stored in, or if the write fails for a reason that is not one of the results.
   */
  updateEntityProperties: (opts: SetPropertiesOptions) => DWReturnType<UpdateEntityPropertiesResult>;
  /**
   * Write the nominations of an entity owned by the user as one whole: after the call the entity has the nominations given and no others, of those in elections it may be nominated in. Either every change is stored or none is.
   * @param target.type - The type of the entity.
   * @param target.id - The id of the entity.
   * @param nominations - Every nomination the entity is to have, see {@link DesiredNomination}. A stored nomination that is left out is removed.
   * @param readFrom - The entity's writable nominations as they were read when `nominations` was computed, each with its `updatedAt`.
   * @returns A `Promise` resolving to a {@link SetEntityNominationsResult}: the counts of what was stored, or the refused result naming its reason when the backend refuses the write because the nominations have changed since `readFrom` was read, because a removed nomination has others listed under it, because the caller holds too many unconfirmed parent nominations or because the project's answers or nominations are locked, in which case nothing of the call was stored.
   * @throws An error if the target has no id, if `nominations` or `readFrom` is not a list, or if the write fails for any reason other than the five named refusals.
   */
  setEntityNominations: (opts: SetEntityNominationsOptions) => DWReturnType<SetEntityNominationsResult>;

  /**
   * Store the signed-in user's own settings: today the preferred locale, the locale the account's mail is sent in.
   * @param opts.settings - The settings to store.
   * @returns A `Promise` resolving to the stored `UserSettings` object.
   * @throws An error if `settings.preferredLocale` is not a supported locale code, in which case nothing is written, or if the write fails.
   */
  updateUserSettings: (opts: WithUserSettings) => DWReturnType<UserSettings>;

  ////////////////////////////////////////////////////////////////////
  // Methods for the Admin App
}

////////////////////////////////////////////////////////////////////
// Return types for the DataWriter methods
////////////////////////////////////////////////////////////////////

/**
 * The type of the return value of the `DataWriter` methods.
 */
export type DWReturnType<TData> = Promise<TData>;

/**
 * The minimal data needed for a logged-in `User`.
 *
 * Every member is read from the verified user and the user-level read the database answers for the caller alone, never from the session object or the URL.
 */
export interface BasicUserData extends WithUserSettings {
  id: Id;
  /**
   * The account's address, the one the user signs in with. Empty when the account has no address of its holder's own: an account an identity provider made holds a placeholder address until a typed address is proved, and a placeholder address is never held here.
   */
  email: string;
  /**
   * The same address as `email`, for a password manager's user-name field. Never a placeholder address, for the same reason.
   */
  username: string;
  role?: UserRole | null;
  /**
   * When the user accepted the terms of use for the project this adapter serves, as the database stamped it. `null` when they have not accepted. When the acceptance cannot be read, the read of the user's data fails instead.
   */
  termsOfUseAccepted: string | null;
  /**
   * Whether the user's account has a password, read on every call of `getBasicUserData`. A user who signed in by a mailed link and has not set one reads `false`. It is always a boolean: when it cannot be read, the read of the user's data fails instead.
   */
  passwordSet: boolean;
  /**
   * The state of the account's address, told by `addressStateOf` from the verified user's address, pending address and the identity provider its `app_metadata` names. `none` and `pending` belong to an account an identity provider made that holds only its placeholder address; every other account is `proved`. A `pending` state carries the address awaiting proof, shown to its own owner. A pending address that has since become another account's, as the user-level read answers it for the caller alone, reads as `none` with `pendingTaken` set. When that cannot be read, the read of the user's data fails instead.
   */
  address: AddressState;
  /**
   * The id of the organization the identity registered through the identity provider in this project, as the user-level read answers it, whether or not the user still edits it. `null` when the identity registered none.
   */
  ownOrganizationId: Id | null;
  /**
   * Whether the organization `ownOrganizationId` names is among the entities the user edits and has no name with text in the adapter's default locale. `false` for every other organization the user edits, whatever its name.
   */
  ownOrganizationUnnamed: boolean;
}

/**
 * One intent posted by `registerIdentityProviderAccount`, with what it carries. A `save` carries the names of the identity's own party, the address the user typed, or both.
 */
export type RegisterIdentityProviderAccountOptions =
  | { intent: 'save'; name?: LocalizedString; shortName?: LocalizedString; email?: string }
  | { intent: 'resend' }
  | { intent: 'acknowledge' };

/**
 * The coarse role of a signed-in user, derived from the grant shapes in their access token: `'admin'` when it carries a grant that opens the Admin App, otherwise `'contestant'` when it carries one that opens the Contestant App. An admin grant is tested first, so a user holding both is an `'admin'`.
 *
 * It is a summary for the app-entry gates, not authorisation: the database's policies decide what a user may read or write.
 */
export type UserRole = 'contestant' | 'admin';

/**
 * Where a sign-out the client reports was made: `'here'` while a sign-out of this document runs, and `'elsewhere'` for any sign-out this document did not start. That is one another tab of the browser made, which the client is told of, or one the auth client made by itself when it found the session gone or a refresh refused, so `'elsewhere'` alone does not say that another tab was the cause.
 */
export type SignOutOrigin = 'here' | 'elsewhere';

/**
 * What the backend says about an invitation code: `valid` when it can still be claimed, `used` when it has been claimed, and `unknown` for a code that is expired or that the project does not hold.
 */
export type InvitationCodeStatus = 'valid' | 'used' | 'unknown';

/**
 * Why a promised grant was not written: the candidate already has another editor, the target is not in the project, or `other` for a reason the database gives that this application does not know.
 */
export type InvitationSkipReason = 'candidate_has_editor' | 'target_not_in_project' | 'other';

/**
 * One promised grant that was not written. Its invitation stays open, so it is reported again by every later claim.
 */
export type SkippedInvitation = GrantClaim & {
  reason: InvitationSkipReason;
};

/**
 * What a claim of the signed-in user’s invitations came to.
 */
export type InvitationClaimResult = {
  /**
   * The grants this claim wrote. Empty when the user had no open invitation.
   */
  claimed: Array<GrantClaim>;
  /**
   * The promises this claim left open.
   */
  skipped: Array<SkippedInvitation>;
};

/**
 * An `Answers` dictionary with `LocalizedAnswer`s.
 */
export type LocalizedAnswers = {
  [questionId: Id]: LocalizedAnswer | null;
};

/**
 * What the answer setters resolve to, discriminated by `type`.
 * - `saved`: the write was stored. `answers` is the entity's answers as stored and validated, and `version` is the entity row's new version, which the next write of the entity carries.
 * - `unverified`: the write was stored, but the answers it read back could not be validated, so what is now stored is unknown. `version` is the entity row's new version, or `undefined` when the reply did not hold one.
 * - `changed`: the entity row has been written since the version the write carried, by its editor elsewhere or by an administrator. Nothing was stored.
 * - `questionsChanged`: an answer sent is to a question made a draft, or put in a draft category, since the questions were read. Nothing was stored, and no write that carries that answer can be until the questions are read again.
 * - `answerOutsideLimit`: the answer sent to the question `questionId` names is outside one of its limits, which the inputs refuse unless the limit has changed since the questions were read. Nothing was stored, and no write that carries that answer can be until the answer is corrected.
 * - `answersLocked`: the project's answers are locked. Nothing was stored.
 * - `storageFull`: the project's account has no room for a file of the write. Nothing was stored.
 * - `fileTooLarge`: a file of the write is larger than its question takes, `maxBytes` at most. Nothing was stored.
 */
export type SetAnswersResult =
  | { type: 'saved'; answers: LocalizedAnswers; version: string }
  | { type: 'unverified'; version: string | undefined }
  | { type: 'changed' }
  | { type: 'questionsChanged' }
  | { type: 'answerOutsideLimit'; questionId: Id }
  | { type: 'answersLocked' }
  | { type: 'storageFull' }
  | { type: 'fileTooLarge'; maxBytes: number };

/**
 * `CandidateData` with localized `answers`. Used for editing.
 * @remarks The naming is a bit misleading and the type could as well be `EditableCandidateData`.
 */
export type LocalizedCandidateData = CandidateData & {
  answers?: LocalizedAnswers | null;
};

/**
 * `OrganizationData` with localized `answers`. Used for editing.
 */
export type LocalizedOrganizationData = OrganizationData & {
  answers?: LocalizedAnswers | null;
};

/**
 * The editable data of an entity of either served type, discriminated by `type`.
 */
export type LocalizedEntityData = (LocalizedCandidateData | LocalizedOrganizationData) & {
  /**
   * Whether the entity has been confirmed by an administrator.
   */
  confirmed: boolean;
};

/**
 * The members every listed entity carries, whatever its type.
 */
type UserEntityBase = {
  id: Id;
  shortName?: string;
  image?: Image;
  /**
   * The colours the entity is shown in: parsed and adjusted for contrast, as the public data's are, so not the stored value. Left out for an entity with no colour and for a stored value that is not a colour.
   */
  color?: Colors;
  /**
   * Whether the entity has been confirmed by an administrator.
   */
  confirmed: boolean;
};

/**
 * One entity the signed-in user edits, as listed by `getUserEntities`: what is needed to show the entity and to ask for its data. Discriminated by `type`.
 */
export type UserEntity =
  | (UserEntityBase & { type: 'candidate'; firstName: string; lastName: string })
  | (UserEntityBase & { type: 'organization'; name: string });

/**
 * The names of an entity as they are stored: one entry for each locale, or `null` where nothing is stored.
 */
export type LocalizedEntityNames = {
  /**
   * The name by locale.
   */
  name: LocalizedString | null;
  /**
   * The short name by locale.
   */
  shortName: LocalizedString | null;
};

/**
 * The entity one of an entity's nominations is nominated under: the party of a candidate, the alliance of a party.
 */
export type EntityNominationParent = {
  /**
   * The type of the entity.
   */
  entityType: EntityType;
  /**
   * The id of the entity.
   */
  entityId: Id;
  /**
   * The entity's name, translated to one locale. Empty when no locale holds a name.
   */
  name: string;
  /**
   * The entity's short name, translated to one locale. Left out when it has none.
   */
  shortName?: string;
};

/**
 * One nomination of an entity the signed-in user edits, as that entity's editor is shown it. It carries the names it is shown with, so it is read without a `DataRoot`.
 */
export type EntityNomination = {
  /**
   * The nomination's id.
   */
  id: Id;
  /**
   * The id of the election the entity is nominated in.
   */
  electionId: Id;
  /**
   * The election's name, translated to one locale. Empty when no locale holds a name.
   */
  electionName: string;
  /**
   * The id of the constituency the entity is nominated in.
   */
  constituencyId: Id;
  /**
   * The constituency's name, translated to one locale. Empty when no locale holds a name.
   */
  constituencyName: string;
  /**
   * The round of the election the nomination is for: 1 when none is stored.
   */
  electionRound: number;
  /**
   * The symbol the entity stands under in the election, such as a candidate's number. Empty when it has none.
   */
  electionSymbol: string;
  /**
   * Whether the nomination has been confirmed by an administrator.
   */
  confirmed: boolean;
  /**
   * How many confirmed nominations there are under it, at any depth, such as those of a party's candidates. A confirmed nomination with any is changed by an administrator alone.
   */
  confirmedUnder: number;
  /**
   * The nomination's custom data as stored, or `null` when it holds none.
   */
  customData: Record<string, unknown> | null;
  /**
   * When the nomination was last updated, as the database states it. A write of the entity's nominations hands it back, so that the write is refused when the nomination has changed since.
   */
  updatedAt: string;
  /**
   * Whether a write of the entity's nominations may change the nomination, as the database decides: it is at its election's current round, in an election that admits the entity's type. The nomination editor manages these nominations alone; every other one is shown where nominations are listed and is left as it is by a save.
   */
  writable: boolean;
  /**
   * The entity the nomination is nominated under. Left out for a nomination with no parent.
   */
  parent?: EntityNominationParent;
};

/**
 * What one of an entity's nominations is to stand under after a write, discriminated by `kind`.
 * - `none`: under nothing, and no typed name is stored.
 * - `entity`: under the nomination of the entity named, at the nomination's own contest. An entity with no nomination there is given one, which an administrator confirms.
 * - `other`: under nothing, with the name of an entity the project does not list, as its editor typed it. The name is stored with the nomination, without surrounding white space.
 * - `keep`: the stored parent and the stored typed name are left as they are. Only a nomination that carries an `id` and stays in its constituency may say so.
 */
export type NominationParentChoice =
  | { kind: 'none' }
  | { kind: 'entity'; entityType: EntityType; entityId: Id }
  | { kind: 'other'; name: string }
  | { kind: 'keep' };

/**
 * One nomination an entity is to have after a write of its nominations.
 */
export type DesiredNomination = {
  /**
   * The id of the stored nomination this one describes. Left out for a nomination that is not stored yet.
   */
  id?: Id;
  /**
   * The id of the election the entity is nominated in. The round is the election's current one and is not stated.
   */
  electionId: Id;
  /**
   * The id of the constituency the entity is nominated in. For a stored nomination, a constituency other than the stored one replaces the nomination with a new one.
   */
  constituencyId: Id;
  /**
   * The symbol the entity stands under in the election, such as a candidate's number. Surrounding white space is not stored, and a blank symbol is stored as none.
   */
  electionSymbol: string;
  /**
   * What the nomination stands under.
   */
  parent: NominationParentChoice;
};

/**
 * What `setEntityNominations` resolves to, discriminated by `type`.
 * - `saved`: the entity's nominations are the ones given. `inserted`, `updated`, `deleted` and `unchanged` count the entity's own nominations, a nomination moved to another constituency once under `deleted` and once under `inserted`; `parentsCreated` counts the nominations created for the entities named as parents.
 * - `refused`: the backend refused the write for the `reason` named, and nothing of the call was stored.
 *   - `changed`: the entity's nominations are no longer those the set was computed from: one was created, moved, edited or removed since they were read, or one below them was confirmed.
 *   - `hasCandidates`: a nomination the write removes, or moves to another constituency, has other nominations listed under it.
 *   - `tooManyPending`: the write would create a parent's nomination while the caller already holds the most unconfirmed ones a caller may.
 *   - `answersLocked`: the project's `access.contestantEditing` is `locked`, and the caller may not edit the project's nominations.
 *   - `nominationsLocked`: the project's `access.contestantEditing` is `nominationsLocked`, and the caller may not edit the project's nominations.
 */
export type SetEntityNominationsResult =
  | { type: 'saved'; inserted: number; updated: number; deleted: number; unchanged: number; parentsCreated: number }
  | { type: 'refused'; reason: 'changed' | 'hasCandidates' | 'tooManyPending' | 'answersLocked' | 'nominationsLocked' };

/**
 * An election and a constituency of it: the place a nomination is for.
 */
export type NominationContest = {
  /**
   * The id of the election.
   */
  electionId: Id;
  /**
   * The id of the constituency.
   */
  constituencyId: Id;
};

/**
 * One entity an entity may place a nomination under: an organization for a candidate, an alliance for an organization.
 */
export type NominationParentOption = {
  /**
   * The entity, in the form a `DataRoot` is given entities in. Its `name` and `shortName` are translated to one locale and its colours are adjusted for contrast. Nothing but its type, id, names, colour and image is stated.
   */
  entity: OrganizationData | AllianceData;
  /**
   * The contests, of those asked about, at which the entity is nominated, in the order they were asked about.
   */
  nominatedIn: ReadonlyArray<NominationContest>;
};

/**
 * The data of one entity the signed-in user edits. The user-level data is not part of it: it is read once by `getBasicUserData`.
 * @typeParam TNominations - Whether to include the `nominations` property, defaulting to `false`.
 */
export type EntityUserData<TNominations extends boolean | undefined = undefined> = {
  /**
   * The data for the entity the `User` edits, of either served type. Its `name` and `shortName` are translated to one locale.
   */
  entity: LocalizedEntityData;
  /**
   * The entity's name and short name in every locale they are stored in, for an entity whose names are localized: an organization has them and a candidate does not. They are held beside the entity because the entity data is the form a `DataRoot` is given, whose names are single strings.
   */
  localizedNames?: LocalizedEntityNames;
  /**
   * The entity's own nominations, confirmed or not, as the one read of them returns them and in its order. An entity with no nomination has an empty list.
   */
  nominations: TNominations extends true ? Array<EntityNomination> : undefined;
  /**
   * The entity row's `updated_at`, exactly as the backend gave it: the version the next answer or property write of the entity carries as its `expectedVersion`. It is compared by the backend; the contestant state only orders two versions of one row, to tell a read older than its own last write.
   */
  version: string;
};

/**
 * The properties a write of a candidate stored, in the form `getEntityUserData` gives them on the entity. A member is present only when its property was among those written.
 */
export type SavedCandidateProps = {
  /**
   * The stored portrait, or `null` when the candidate has none.
   */
  image?: Image | null;
  /**
   * The first name.
   */
  firstName?: string;
  /**
   * The last name.
   */
  lastName?: string;
};

/**
 * The properties a write of an organization stored, in the form `getEntityUserData` gives them on the entity. A member is present only when its property was among those written.
 */
export type SavedOrganizationProps = {
  /**
   * The stored logo, or `null` when the organization has none.
   */
  image?: Image | null;
  /**
   * The name, translated to one locale. Empty when no locale holds a name.
   */
  name?: string;
  /**
   * The short name, translated to one locale, or `null` when it has none.
   */
  shortName?: string | null;
  /**
   * The colour, or `null` when it has none.
   */
  color?: Colors | null;
};

/**
 * The properties a write stored, of the one served type the written entity is.
 */
export type SavedEntityProps = SavedCandidateProps | SavedOrganizationProps;

/**
 * What `updateEntityProperties` resolves to, discriminated by `type`.
 * - `saved`: the properties given were stored. `properties` holds them as an entity read gives them, and `localizedNames` holds each written name as stored by locale; each holds a member only for a property that was written. `version` is the entity row's new version, which the next write of the entity carries.
 * - `nameRefused`: the backend refused the write because it changes a name of an entity that has been confirmed. Nothing of the call was stored.
 * - `changed`: the entity row has been written since the version the write carried. Nothing of the call was stored.
 * - `answersLocked`: the project's answers are locked. Nothing of the call was stored.
 * - `storageFull`: the project's account has no room for the image. Nothing of the call was stored.
 * - `fileTooLarge`: the image is larger than the field takes, `maxBytes` at most. Nothing of the call was stored.
 */
export type UpdateEntityPropertiesResult =
  | { type: 'saved'; properties: SavedEntityProps; localizedNames: Partial<LocalizedEntityNames>; version: string }
  | { type: 'nameRefused' }
  | { type: 'changed' }
  | { type: 'answersLocked' }
  | { type: 'storageFull' }
  | { type: 'fileTooLarge'; maxBytes: number };

/**
 * What starts an admin job's `admin_jobs` row.
 */
export type StartJobRecordOptions = {
  jobType: AdminFeature;
  /** The election the run is scoped to. */
  electionId?: Id;
};

/** What starting a job comes to: `running` when the project has a live job of the feature already, and `featureOff` when it does not have the feature. */
export type StartJobOutcome = { type: 'success'; job: JobInfo } | { type: 'running' } | { type: 'featureOff' };

/**
 * One write of a live job's `admin_jobs` row by the task running the job. Every write moves the row's heartbeat; one carrying `endStatus` ends the job and sets its end time.
 */
export type UpdateJobRecordOptions = {
  jobId: JobInfo['id'];
  data: {
    /** The share of the job done, from 0 to 1. */
    progress?: number;
    /** Every message of the job so far, which replace the stored ones. */
    messages?: Array<JobMessage>;
    endStatus?: PastJobStatus;
    /** The run's input parameters, recorded verbatim. */
    input?: Serializable | null;
    /** The results the job accumulated, up to the point it ended. */
    output?: Serializable | null;
    /** The feature's own summary of the run, such as `{ questionsProcessed: n }`. */
    metadata?: Serializable | null;
  };
};

/**
 * Which of the project's jobs to list. Live jobs are those `running` or `aborting`; the others have ended.
 */
export type ListJobRecordsOptions = {
  live: boolean;
  jobType?: AdminFeature;
  /** Only jobs in one of these states. */
  statuses?: ReadonlyArray<JobStatus>;
  /** Only jobs whose row was written after this time. */
  updatedAfter?: Date;
};

////////////////////////////////////////////////////////////////////
// Types for building the params to DataWriter methods
////////////////////////////////////////////////////////////////////

export type SetAnswersOptions = WithTargetEntity & WithAnswerData & WithExpectedVersion;

/**
 * A new image as a write carries it: the file alone, without the preview the editor is shown, which holds the whole file again.
 */
export type WrittenImage = { file: File };

/**
 * Editable properties as a write carries them.
 */
export type WrittenProps<TProps extends { image?: ImageWithFile | null }> = Omit<TProps, 'image'> & {
  /**
   * A new image, or `null` to remove the stored one.
   */
  image?: WrittenImage | null;
};

/**
 * What a write of an entity's properties carries: the entity, and the properties of its own type that changed.
 */
export type SetPropertiesOptions = (
  | (WithTargetEntity<'candidate'> & { properties: WrittenProps<CandidateEditableProps> })
  | (WithTargetEntity<'organization'> & { properties: WrittenProps<OrganizationEditableProps> })
) & {
  /**
   * The locale the written names are translated to in the result. Defaults to the adapter's default locale, as in `getEntityUserData`.
   */
  locale?: string;
} & WithExpectedVersion;

/**
 * The version of the entity row a write was built on. The write is stored only while the row still holds it.
 */
export type WithExpectedVersion = {
  /**
   * The entity row's `updated_at`, exactly as `getEntityUserData` or the previous write of the entity gave it.
   */
  expectedVersion: string;
};

/**
 * What a write of an entity's nominations carries: the entity, every nomination it is to have, and the nominations the list was computed from. A stored nomination the list leaves out is removed, so an empty list removes them all.
 */
export type SetEntityNominationsOptions = WithTargetEntity & {
  nominations: ReadonlyArray<DesiredNomination>;
  /**
   * The entity's writable nominations, as they were read when `nominations` was computed from them: every one of them. Only those whose `writable` is `true` are handed to the database. The write is refused as `changed` when the stored ones differ, so that a nomination created, moved or edited since the read is neither removed nor written back.
   */
  readFrom: ReadonlyArray<Pick<EntityNomination, 'id' | 'updatedAt' | 'writable'>>;
};

/**
 * What a read of an entity's parent options carries: the entity, the contests to say of each option whether it is nominated there, and the locale the options' names are translated to.
 */
export type GetNominationParentOptionsOptions = WithTargetEntity & {
  contests: ReadonlyArray<NominationContest>;
  locale: string;
};

/** What a name-change request carries: the entity and the names asked for. */
export type RequestNameChangeOptions = {
  type: ServedEntityType;
  id: Id;
  names: EntityNames;
};

/** The outcome of a name-change request; see `DataWriter.requestNameChange`. `version` is the request's `updated_at` as the backend gave it. */
export type RequestNameChangeResult =
  | { type: 'success'; id: Id; version: string }
  | { type: 'locked' }
  | { type: 'notConfirmed' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/** What a read of an entity's notices carries. */
export type GetNoticesOptions = {
  type: ServedEntityType;
  id: Id;
};

/** The outcome of dismissing a notice. */
export type DismissNoticeResult = { type: 'success' } | { type: 'failure' };

export type GetUserEntitiesOptions = {
  locale?: string;
};

/**
 * What a request for a sign-in link carries: the locale of the mail, and an address, an invitation code or both.
 */
export type RequestSignInLinkOptions = {
  locale: string;
  /** The visitor's token of the bot check, when the deployment has the check on. */
  botCheckToken?: string;
} & ({ email: string; code?: string } | { email?: string; code: string });

/**
 * What a request for a password-recovery link carries: the address to mail, the locale of the mail, and the app the request is made in.
 */
export type RequestPasswordRecoveryOptions = {
  email: string;
  locale: string;
  /** The app the request is made in, so that the mailed link lands there. The Admin App names itself; the Contestant App names nothing. */
  app?: 'admin';
  /** The visitor's token of the bot check, when the deployment has the check on. */
  botCheckToken?: string;
};

/**
 * What a request for an address to be proved carries: the address the user typed and the locale of the mail.
 */
export type RequestAddressConfirmationOptions = { email: string; locale: string };

/**
 * What a request for an address to be proved comes to.
 * - `sent`: a link was mailed to the address.
 * - `in-use`: the address is another account's.
 * - `invited`: an open invitation of the project is addressed to it, with nothing mailed. The person is to sign in by email with that invitation instead.
 * - `refused`: anything else, with nothing mailed.
 */
export type AddressConfirmationResult = 'sent' | 'in-use' | 'invited' | 'refused';

export type GetEntityUserDataOptions<TNominations extends boolean | undefined> = {
  /**
   * The type of the entity to read.
   */
  type: ServedEntityType;
  /**
   * The id of the entity to read.
   */
  id: Id;
  loadNominations?: TNominations;
  locale?: string;
};

export type WithTargetId = {
  id: Id;
};

export type WithTargetEntity<TType extends ServedEntityType = ServedEntityType> = {
  target: {
    /**
     * The type of the target entity.
     */
    type: TType;
    /**
     * The id of the target entity.
     */
    id: Id;
  };
};

export type WithAnswerData = {
  answers: LocalizedAnswers;
};

/**
 * The one colour an entity's editor stores: a hex colour, `#` followed by three or six hexadecimal digits, for the default theme. The colour of the dark theme is derived when the entity is read.
 */
export type EditableEntityColor = {
  normal: string;
};

/**
 * The image an entity's editor may write: a candidate's portrait or an organization's logo.
 */
type EditableImageProps = {
  /**
   * The image with the file to upload, or `null` to remove the stored image. The database deletes the stored file once the entity no longer names it.
   */
  image?: ImageWithFile | null;
};

/**
 * The properties of a candidate that its editor may write, beside its answers. A write carries the properties that changed and no others.
 */
export type CandidateEditableProps = EditableImageProps & {
  /**
   * The first name. Surrounding whitespace is not stored.
   */
  firstName?: string;
  /**
   * The last name. Surrounding whitespace is not stored.
   */
  lastName?: string;
};

/**
 * The properties of an organization that its editor may write, beside its answers. A write carries the properties that changed and no others.
 */
export type OrganizationEditableProps = EditableImageProps & {
  /**
   * The name by locale. Entries are trimmed and blank ones are not stored; a name with no entry left, or `null`, is stored as no name.
   */
  name?: LocalizedString | null;
  /**
   * The short name by locale, normalised as `name` is, or `null` to clear it.
   */
  shortName?: LocalizedString | null;
  /**
   * The colour, or `null` to clear it. A stored colour is replaced whole.
   */
  color?: EditableEntityColor | null;
};

/**
 * The editable properties of an entity of the given served type.
 */
export type EditablePropsOf<TType extends ServedEntityType> = {
  candidate: CandidateEditableProps;
  organization: OrganizationEditableProps;
}[TType];

/**
 * The name of a property the editor of an entity of either served type may write.
 */
export type EditableEntityProperty = keyof CandidateEditableProps | keyof OrganizationEditableProps;

export type UserSettings = {
  /**
   * A supported locale code, the locale the account's mail is sent in. Absent when none is stored.
   */
  preferredLocale?: string;
};

export type WithUserSettings = {
  settings: UserSettings;
};

/**
 * One locale's lists of the question `customData` keys stored for each locale, as a language model writes them.
 */
export type QuestionLocaleCustomData = {
  arguments?: Array<QuestionArguments>;
  infoSections?: Array<QuestionInfoSection>;
  terms?: Array<TermDefinition>;
};

/** The signed-in account's second factor. */
export type SecondFactorState = {
  /** Whether the account has a verified factor. */
  enrolled: boolean;
  /** Whether this session must give a second factor before its administrative access counts. */
  owed: boolean;
  /** Whether the deployment requires a second factor of the account, whether or not it has one. */
  required: boolean;
  /** Whether this session must give a second factor before the caller's entities in the project count, when the read asked for it. */
  contestantOwed?: boolean;
};

/**
 * The outcome of confirming a code of the authenticator app. A failure names its `reason`: the code is wrong or too old, or too many codes were tried and the next must wait.
 */
export type SecondFactorVerifyResult = { type: 'success' } | { type: 'failure'; reason: 'wrong' | 'throttled' };

/** What an authenticator app is given when a second factor is set up. */
export type SecondFactorEnrollment = {
  factorId: string;
  /** The QR code as an image address. */
  qrCode: string;
  /** The secret the QR code holds, for typing it in. */
  secret: string;
};

/** The new password, and the current one when the session began with a password. */
export type SetPasswordOptions = {
  /** The new password. */
  password: string;
  /** The password the account has now. A session a mailed link began gives none. */
  currentPassword?: string;
};

/**
 * The outcome of a password change. A refusal the user can mend names its `reason`: the current password was not given though the session needs it, or it is not the account's.
 */
export type SetPasswordResult =
  | { type: 'success' }
  | { type: 'refused'; reason: 'current-password-required' | 'current-password-wrong' }
  | { type: 'failure' };
