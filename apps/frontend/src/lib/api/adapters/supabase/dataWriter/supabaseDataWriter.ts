import {
  EntityNoticesSchema,
  getLocalized,
  log,
  NameChangeRequestReplySchema,
  SERVED_ENTITY_TYPES,
  staticSettings
} from '@openvaa/app-shared';
import { PROPERTY_MAP } from '@openvaa/supabase-types';
import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
import { parseRetryAfter, TooManyRequestsError } from '#lib/api/base/tooManyRequestsError.ts';
import { UniversalDataWriter, UNVERIFIED_ANSWERS } from '#lib/api/base/universalDataWriter.ts';
// Imported from the module rather than the `#lib/auth` barrel on purpose: the barrel also re-exports `getUserData`, which reaches `#lib/api/dataWriter` and back to this file.
import { ADMIN_GRANTS, CONTESTANT_GRANTS, hasAnyGrant, parseGrantClaims, readGrants } from '#lib/auth/roles.ts';
import {
  addressStateOf,
  hasDefaultLocaleName,
  isPlaceholderAddress
} from '#lib/contestant/utils/identityProviderAccount.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { ensureColors } from '#lib/utils/color/ensureColors.ts';
import { toHexColor } from '#lib/utils/color/toHexColor.ts';
import { constants } from '#lib/utils/constants.ts';
import { normalizeLocalizedName } from '#lib/utils/localizedText.ts';
import { isSessionGone } from '../sessionGone';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS, isEdgeRuntimeRefusalResponse } from '../utils/edgeRuntimeRefusal';
import { removeUploadedEntityImages, uploadEntityImage } from '../utils/entityImageUpload';
import { parseEntityNominations } from '../utils/entityNominations';
import {
  parseAddressConfirmationAnswer,
  parseCodeSignIn,
  parseInvitationClaim,
  parseInvitationCodeStatus,
  parsePasswordRecoveryRequest,
  parseSignInLinkRequest
} from '../utils/invitationAccess';
import { localizeRow } from '../utils/localizeRow';
import { parseNominationParentOptions } from '../utils/nominationParentOptions';
import {
  answersOf,
  colorOf,
  imageOf,
  localizedStringOf,
  parseAnswersColumn,
  parseColorColumn,
  parseImageColumn,
  parseLocalizedStringColumn,
  STORED_HEX_COLOR
} from '../utils/parseJsonbColumn';
import { parseRpcAnswer } from '../utils/rpcAnswer';
import { parseSetEntityNominationsAnswer } from '../utils/setEntityNominationsAnswer';
import { toDataObject } from '../utils/toDataObject';
import { parseCallerAccountState, parseRegisteredOrganization, parseUserEntities } from '../utils/userEntities';
import type { EntityNotices, LocalizedString, ServedEntityType } from '@openvaa/app-shared';
import type { Colors, EntityType } from '@openvaa/data';
import type { Json } from '@openvaa/supabase-types';
import type { Session, User } from '@supabase/supabase-js';
import type { z } from 'zod';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type {
  AddressConfirmationResult,
  BasicUserData,
  CandidateEditableProps,
  DesiredNomination,
  DismissNoticeResult,
  DWReturnType,
  EditableEntityColor,
  EditableEntityProperty,
  EditablePropsOf,
  EntityNomination,
  EntityUserData,
  GetEntityUserDataOptions,
  GetNominationParentOptionsOptions,
  GetNoticesOptions,
  GetUserEntitiesOptions,
  InvitationClaimResult,
  InvitationCodeStatus,
  LocalizedEntityData,
  LocalizedEntityNames,
  NominationParentChoice,
  NominationParentOption,
  OrganizationEditableProps,
  RequestAddressConfirmationOptions,
  RequestNameChangeOptions,
  RequestNameChangeResult,
  RequestPasswordRecoveryOptions,
  RequestSignInLinkOptions,
  SavedCandidateProps,
  SavedOrganizationProps,
  SetAnswersOptions,
  SetAnswersResult,
  SetEntityNominationsOptions,
  SetEntityNominationsResult,
  SetPropertiesOptions,
  SignOutOrigin,
  UpdateEntityPropertiesResult,
  UserEntity,
  UserRole,
  UserSettings,
  WithUserSettings
} from '#lib/api/base/dataWriter.type.ts';
import type { GrantClaim } from '#lib/auth/roles.ts';
import type { AddressState } from '#lib/contestant/utils/identityProviderAccount.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type { EntityNominationRow } from '../utils/entityNominations';
import type { NominationParentOptionRow } from '../utils/nominationParentOptions';
import type { ParseSource } from '../utils/parseOutcome.type';

/**
 * The user metadata key the account's preferred locale is stored under, the one `public.resolve_email_variables` reads for the account's mail.
 */
const PREFERRED_LOCALE_KEY = 'preferred_locale';

/**
 * The value when it is the code of one of `staticSettings.supportedLocales`, else `undefined`.
 */
function supportedLocaleOf(value: unknown): string | undefined {
  return typeof value === 'string' && staticSettings.supportedLocales.some(({ code }) => code === value)
    ? value
    : undefined;
}

/**
 * Whether a `functions.invoke` error is the edge runtime's refusal of a request no worker ran. `functions.invoke` keeps the response as the error's `context` when an answer came.
 */
async function refusedByEdgeRuntime(error: unknown): Promise<boolean> {
  const context = (error as { context?: unknown }).context;
  return context instanceof Response && isEdgeRuntimeRefusalResponse(context);
}

/**
 * How many sign-outs of the browser's client this document is making now. The client reports a sign-out before its `signOut` returns, so a sign-out reported while this is above zero is this document's own. Only a browser counts: a server render has no other tab to tell its own sign-out from.
 */
let signOutsRunningHere = 0;

/**
 * The table that holds the rows of each entity type the application serves.
 *
 * The one place a served entity type is turned into a table name. The table a write goes to, the folder an upload is stored under and the labels of the parse reports are all read from it, so the three cannot disagree. Storage's own policy maps the folder back to the entity type.
 */
const ENTITY_TABLES = {
  candidate: 'candidates',
  organization: 'organizations'
} as const satisfies Record<ServedEntityType, string>;

/** A table an entity of a served type is stored in. */
type EntityTable = (typeof ENTITY_TABLES)[ServedEntityType];

/**
 * The properties an entity's editor may write through `updateEntityProperties`, for each entity type the application serves, each with the column it is stored in.
 *
 * Each type's entry names every editable property of that type, as {@link EditablePropsOf} states them, and no other. It is also the application's side of the column grant. The database grants every signed-in caller one column list for each entity table, and that list admits columns no editor writes from the application: `subtype`, `info`, `custom_data`, `answers` and `confirmed`. This map is the narrower list: a property that is not in the target type's entry is refused by name before any request is made, so nothing a caller hands the writer past the option types can reach those columns.
 *
 * A column whose name differs from its property is read from the shared property-to-column map. `image`, `name` and `color` are stored under their own names, which that map does not hold.
 */
const ENTITY_PROPERTY_COLUMNS = {
  candidate: {
    image: 'image',
    firstName: PROPERTY_MAP.firstName,
    lastName: PROPERTY_MAP.lastName
  },
  organization: {
    image: 'image',
    name: 'name',
    shortName: PROPERTY_MAP.shortName,
    color: 'color'
  }
} as const satisfies { [TType in ServedEntityType]: Record<keyof EditablePropsOf<TType>, string> };

/**
 * The editable properties of either served type, read by name once {@link writableColumnsOf} has checked them against the target type.
 */
type AnyEditableProps = CandidateEditableProps & OrganizationEditableProps;

/**
 * The stored properties of either served type, collected by name as they are read back.
 */
type AnySavedProps = SavedCandidateProps & SavedOrganizationProps;

/**
 * The served entity types whose name and short name are localized columns, read with the entity as names by locale. A candidate's name is its first and last name, which are not localized. Whether an editor may write the names is the separate fact of {@link ENTITY_PROPERTY_COLUMNS}.
 */
const LOCALIZED_NAME_TYPES: ReadonlySet<ServedEntityType> = new Set(['organization']);

/**
 * The SQLSTATE of each database refusal a contestant's save tells apart. Each is raised for that refusal alone, so a refusal is recognised by its code and never by its text:
 * - `nameImmutable`: a changed name or short name of a confirmed entity, raised by `public.enforce_entity_immutability` in `apps/supabase/supabase/schema/011-validation-functions.sql`.
 * - `answersLocked`: a write while the project's contestant editing is `locked`, raised by `public.upsert_answers`, `public.update_entity_properties` and `public.set_entity_nominations` in `apps/supabase/supabase/schema/503-entity-rpcs.sql`.
 * - `nominationsChanged`: a set of nominations computed from nominations that have changed since they were read, raised by `public.set_entity_nominations`.
 * - `pendingParentCap`: one unconfirmed parent nomination more than a caller may originate, raised by `public.enforce_nomination_confirmation` in `011-validation-functions.sql`.
 * - `listedUnder`: the removal or move of a nomination that other nominations are listed under, raised by `public.set_entity_nominations`.
 * - `nominationsLocked`: a write of nominations while the project's contestant editing is `nominationsLocked`, raised by `public.set_entity_nominations`.
 * - `entityChanged`: an answer or property write built on a version of the entity row that has been written since, raised by `public.upsert_answers` and `public.update_entity_properties`.
 * - `nameRequestNotConfirmed`: a name-change request for an entity that is not confirmed, whose editor changes its names directly, raised by `public.request_entity_name_change` in `509-admin-nomination-review-rpcs.sql`.
 */
export const REFUSAL_CODES = {
  nameImmutable: 'OV001',
  answersLocked: 'OV002',
  nominationsChanged: 'OV003',
  pendingParentCap: 'OV004',
  listedUnder: 'OV005',
  nominationsLocked: 'OV006',
  entityChanged: 'OV007',
  nameRequestNotConfirmed: 'OV009'
} as const;

/** The SQLSTATE a caller without an editor grant on the entity is refused with. */
const FORBIDDEN_CODE = '42501';

/** The event name of a name-change request or a notice call that did not complete or answered out of shape. The call and the SQLSTATE go in the attributes, never a name or a reason. */
const NOTICE_CALL_FAILURE_MESSAGE = 'A contestant request or notice call did not complete.';

/**
 * Supabase implementation of the DataWriter.
 * Auth methods use Supabase GoTrue via `this.supabase.auth`.
 * Cookie-based sessions are used -- the Supabase client attaches the session JWT automatically.
 */
export class SupabaseDataWriter extends supabaseAdapterMixin(UniversalDataWriter) {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
    this.#verifySession = config.verifySession;
  }

  /** The request's own verification, when the writer was built over one; see `_getBasicUserData`. */
  readonly #verifySession: SupabaseAdapterConfig['verifySession'];

  ////////////////////////////////////////////////////////////////////
  // AUTH METHODS
  ////////////////////////////////////////////////////////////////////

  protected async _login({ username, password }: { username: string; password: string }) {
    const { error } = await this.supabase.auth.signInWithPassword({
      email: username,
      password
    });
    if (error) throw new Error(error.message);
    return { type: 'success' as const };
  }

  protected async _logout() {
    // In the browser, call the server-side logout endpoint to clear httpOnly cookies.
    // Client-side signOut alone cannot remove httpOnly cookies set by createServerClient.
    if (typeof window !== 'undefined') {
      // reason: the endpoint is named by route key, never assembled from the current URL. Reading the locale off `window.location.pathname` returns 'contestant' for an unprefixed Contestant App route and yields a doubled path; a constant cannot go wrong that way. The endpoint clears cookies and returns json, so it carries no locale prefix.
      const response = await fetch(ROUTE.AuthLogout, { method: 'POST' });
      // Whether the cookies still hold the session depends on what failed, so the failure is thrown for the caller to report, and the browser's own session is left as it is.
      if (!response.ok) throw new Error(`The logout endpoint answered ${response.status}.`);
    }
    const { error } = await this.#signOutCounted();
    if (error) throw new Error(error.message);
    return { type: 'success' as const };
  }

  /**
   * Sign the client out, locally, counted in the browser as a sign-out this document makes while it runs.
   * @returns The client's answer.
   */
  async #signOutCounted() {
    if (typeof window === 'undefined') return this.supabase.auth.signOut({ scope: 'local' });
    signOutsRunningHere += 1;
    try {
      return await this.supabase.auth.signOut({ scope: 'local' });
    } finally {
      signOutsRunningHere -= 1;
    }
  }

  /**
   * Subscribe to the sign-outs the client reports: its own, in a browser those of another tab, which the client is told of, and those it makes by itself when it finds the session gone or a refresh refused.
   * @param handler - Called once for each sign-out: with `'here'` while a sign-out of this document runs, and with `'elsewhere'` for any sign-out this document did not start, whether another tab's or one the client made by itself.
   * @returns The function that ends the subscription.
   */
  protected _onSignOut(handler: (origin: SignOutOrigin) => void): () => void {
    const {
      data: { subscription }
    } = this.supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') handler(signOutsRunningHere > 0 ? 'here' : 'elsewhere');
    });
    return () => subscription.unsubscribe();
  }

  /**
   * Tell whether this writer's client holds no session any more, by the one rule both apps decide on after a failure.
   * @returns `true` when the client answers no session and no error, and `false` otherwise.
   */
  protected async _isSessionGone(): Promise<boolean> {
    return isSessionGone(this.supabase);
  }

  /**
   * Override the public `logout` to skip UniversalDataWriter's dual POST+backendLogout pattern.
   * Supabase handles everything via `signOut` -- no separate client-side POST is needed.
   */
  async logout(): DWReturnType<DataApiActionResult> {
    return this._logout();
  }

  protected async _setPassword({ password }: { password: string }) {
    const { error } = await this.supabase.auth.updateUser({ password });
    if (error) throw new Error(error.message);
    // `auth.updateUser({ password })` leaves the session's access token as it is: the auth service answers with the user and issues no new token, and a read made with the same token straight afterwards sees the account's password as set.
    // No `refreshSession()` follows for that reason. It would cost a network round-trip on every password set, and an expired refresh token would turn a working password set into a thrown error.
    return { type: 'success' as const };
  }

  protected async _updateUserSettings({ settings }: WithUserSettings): DWReturnType<UserSettings> {
    const language = supportedLocaleOf(settings?.language);
    if (!language) throw new Error('updateUserSettings: the language is not a supported locale');
    const { error } = await this.supabase.auth.updateUser({ data: { [PREFERRED_LOCALE_KEY]: language } });
    if (error) throw new Error(`updateUserSettings: ${error.message}`);
    return { language };
  }

  protected async _acceptTermsOfUse() {
    // The payload states nothing: the scoped helper supplies the project, and the database supplies who accepts and when. No row is read back, because an acceptance that already exists returns none.
    const { error } = await this.scopedFrom('terms_of_use_acceptances').upsert({});
    if (error) throw new Error(`acceptTermsOfUse: ${error.message}`);
    return { type: 'success' as const };
  }

  ////////////////////////////////////////////////////////////////////
  // INVITATION METHODS
  ////////////////////////////////////////////////////////////////////

  /**
   * Call one operation of the `account-access` Edge Function for this adapter's project.
   *
   * The one site that invokes the function, so every operation names its project the same way. `operation` and `project_id` are written after the operation's own fields, so no field can replace either.
   *
   * A request the edge runtime refused before any worker ran it, as it does when the worker it chose has just retired, is sent once more after a short wait: the function did no work for it, so the second request is the only one it sees.
   * @param operation - The operation to call.
   * @param fields - The operation's own fields.
   * @returns The function's answer, not yet validated.
   * @throws TooManyRequestsError when the function refuses the caller with HTTP 429.
   * @throws Error naming the operation when the function cannot be reached or answers with any other error status.
   */
  async #accountAccess(
    operation: 'check-code' | 'request-link' | 'code-sign-in' | 'request-recovery' | 'confirm-address',
    fields: Record<string, string>
  ): Promise<unknown> {
    const invoke = () =>
      this.supabase.functions.invoke('account-access', {
        body: { ...fields, operation, project_id: this.projectId }
      });
    let { data, error } = await invoke();
    if (error && (await refusedByEdgeRuntime(error))) {
      await new Promise((resolve) => setTimeout(resolve, EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS));
      ({ data, error } = await invoke());
    }
    if (error) {
      const context = (error as { context?: unknown }).context;
      if (context instanceof Response && context.status === 429)
        throw new TooManyRequestsError(parseRetryAfter(context.headers.get('Retry-After')));
      throw new Error(`account-access ${operation}: ${error.message}`);
    }
    return data;
  }

  protected async _checkInvitationCode({ code }: { code: string }): DWReturnType<InvitationCodeStatus> {
    return parseInvitationCodeStatus(await this.#accountAccess('check-code', { code }));
  }

  protected async _requestSignInLink({ email, code, locale }: RequestSignInLinkOptions) {
    // An absent member is left out of the body rather than sent as `undefined`, so the body states exactly what the caller gave.
    const fields: Record<string, string> = { locale };
    if (email !== undefined) fields.email = email;
    if (code !== undefined) fields.code = code;
    parseSignInLinkRequest(await this.#accountAccess('request-link', fields));
    return { type: 'success' as const };
  }

  protected async _requestPasswordRecovery({ email, locale, app }: RequestPasswordRecoveryOptions) {
    parsePasswordRecoveryRequest(
      await this.#accountAccess('request-recovery', app ? { email, locale, app } : { email, locale })
    );
    return { type: 'success' as const };
  }

  protected async _requestAddressConfirmation({
    email,
    locale
  }: RequestAddressConfirmationOptions): Promise<AddressConfirmationResult> {
    // The operation reads the caller from the access token this client sends, so it asks only about the signed-in user's own account. A refused session, an outage and a body of any other shape all mean nothing was mailed, so each is `refused`; the log names the failure and never the address.
    try {
      return parseAddressConfirmationAnswer(await this.#accountAccess('confirm-address', { email, locale }));
    } catch (e) {
      log.error(`requestAddressConfirmation: ${e instanceof Error ? e.message : 'No error message'}`);
      return 'refused';
    }
  }

  protected async _signInWithInvitationCode({ code, password }: { code: string; password: string }) {
    const answer = parseCodeSignIn(await this.#accountAccess('code-sign-in', { code, password }));
    if (answer.result !== 'signed-in') return { type: 'failure' as const };
    // The two tokens are a session's credentials. They go to this adapter's own auth client, which stores the session where the client keeps it, and to nothing else: no field holds them, no log line names them and the result carries neither.
    const { error } = await this.supabase.auth.setSession({
      access_token: answer.access_token,
      refresh_token: answer.refresh_token
    });
    if (error) throw new Error(`signInWithInvitationCode: ${error.message}`);
    return { type: 'success' as const };
  }

  protected async _getProjectGrants(): DWReturnType<Array<GrantClaim>> {
    // The project is the call's only argument. The database reads the caller from the session, so nothing sent from here can point the read at someone else's grants.
    const { data, error } = await this.supabase.rpc('get_user_project_grants', { p_project_id: this.projectId });
    if (error) throw new Error(`getProjectGrants: ${error.message}`);
    return parseGrantClaims(data);
  }

  protected async _claimInvitations(): DWReturnType<InvitationClaimResult> {
    // The project is the call's only argument. The database reads the user and their confirmed address from the session, so nothing sent from here can point the claim at someone else's invitation.
    const { data, error } = await this.supabase.rpc('claim_invitations', { p_project_id: this.projectId });
    if (error) throw new Error(`claimInvitations: ${error.message}`);
    return parseInvitationClaim(data);
  }

  ////////////////////////////////////////////////////////////////////
  // USER DATA METHODS
  ////////////////////////////////////////////////////////////////////

  protected async _getBasicUserData(): DWReturnType<BasicUserData> {
    // The authority claim decoded below is read only from a VERIFIED session. `getSession()` alone reads the session straight out of the configured storage, the request's `sb-*` cookies, and checks only its self-reported `expires_at`, so a claim decoded from it is attacker-suppliable. On the server the request's `safeGetSession` supplies the pair: it is verified once per request with `getUser()` and pairs the user only with a token storage held both before and after the verification. Elsewhere the writer verifies on its own, `getUser()` first and only then the session. Either way `user` is the verified one from the same pair, never the session's own unverified proxy, and the order is what lets `requireVerifiedAdmin` gate the `/api/admin/jobs/**` endpoints on a role rather than on a claim.
    const { session, user } = this.#verifySession ? await this.#verifySession() : await this.#verifyOwnSession();
    if (!session || !user) throw new Error('No active session');

    // Read the VERIFIED access token's grant claim through the shared reader rather than decoding it here: `readGrants` is the single place a token's authority claim is parsed, and it fails closed on every malformed shape.
    const grants = readGrants(session.access_token);

    // Determine the coarse role from the grant shapes, against the one declaration of each entry-point set that the two login gates also read, so a shape added to a set reaches every reader.
    //
    // The admin arm is tested first, so an admin grant is never masked: an identity holding both an admin grant and an entity editor grant is an administrator who also maintains an entity, and the Admin App admits the `'admin'` role alone. The Contestant App decides what a user may edit from the list of their entities, not from this role.
    let role: UserRole | null = null;
    if (hasAnyGrant(grants, ADMIN_GRANTS)) {
      role = 'admin';
    } else if (hasAnyGrant(grants, CONTESTANT_GRANTS)) {
      role = 'contestant';
    }

    // The verified user's metadata is the auth service's current row, not the token's copy.
    const language = supportedLocaleOf(user.user_metadata?.[PREFERRED_LOCALE_KEY]);

    // At most one row comes back: row-level security returns only the caller's own rows, the scoped helper adds this adapter's project, and the user and project pair is the table's primary key.
    const { data: acceptance, error: acceptanceError } = await this.scopedFrom('terms_of_use_acceptances')
      .select('accepted_at')
      .maybeSingle();
    // A failed read is thrown and never turned into a value: it is neither "accepted" nor "not accepted". Read as not accepted, it would show the gate again after every acceptance for as long as the read keeps failing.
    if (acceptanceError)
      throw new Error(`getBasicUserData: could not read the terms-of-use acceptance: ${acceptanceError.message}`);
    const termsOfUseAccepted = acceptance?.accepted_at ?? null;

    // Whether the account has a password, and whether the address it is changing to is now another account's, which the database answers for the caller alone. Like the acceptance read above, a failed or malformed read is thrown and never turned into a value: neither fact is "yes" or "no" then, and whoever decides on them must not be handed a guess.
    const { data: accountState, error: accountStateError } = await this.supabase.rpc('get_caller_account_state');
    if (accountStateError)
      throw new Error(`getBasicUserData: could not read the account state: ${accountStateError.message}`);
    const { passwordSet, pendingEmailTaken: pendingTaken } = parseCallerAccountState(accountState);

    // The address state, from the verified user alone: the provider its app metadata names, its address and its pending address. A pending address another account now holds can no longer be proved, so it reads as no address, and the holder is asked for one again.
    const stated = addressStateOf({
      email: user.email,
      newEmail: user.new_email,
      identityProvider: user.app_metadata?.identity_provider
    });
    const address: AddressState =
      stated === 'proved'
        ? { state: 'proved' }
        : stated === 'pending' && !pendingTaken && user.new_email
          ? { state: 'pending', email: user.new_email }
          : { state: 'none', pendingTaken: stated === 'pending' && pendingTaken };
    // A placeholder address is an identifier derived from the provider's persistent id, so it is never handed on as the account's address.
    const email = isPlaceholderAddress(user.email) ? '' : (user.email ?? '');

    // The organization the caller's identity registered in this project, which the database answers with the user's entities. Only an account an identity provider made can have registered one, so no other account, an administrator's among them, makes the read.
    const { ownOrganizationId, ownOrganizationUnnamed } = await this.#ownOrganization(
      user.app_metadata?.identity_provider
    );

    return {
      id: user.id,
      email,
      username: email,
      role,
      termsOfUseAccepted,
      passwordSet,
      address,
      ownOrganizationId,
      ownOrganizationUnnamed,
      settings: { language }
    };
  }

  /**
   * Run a write whose files are already uploaded, or are uploaded inside it, and remove those files again, best effort, when the write does not land: when it answers an error, a refusal included, or throws. A write that lands keeps them, since its row now names them.
   * @param uploaded - The paths uploaded for the write, read once the write has settled.
   * @param write - The write, answering a Supabase result.
   * @returns The write's result, unchanged.
   * @throws What the write threw, after the removal.
   */
  async #removingUploadsUnlessStored<TResult extends { error: unknown }>(
    uploaded: ReadonlyArray<string>,
    write: () => PromiseLike<TResult>
  ): Promise<TResult> {
    let result: TResult;
    try {
      result = await write();
    } catch (error) {
      await removeUploadedEntityImages(this.supabase, uploaded);
      throw error;
    }
    if (result.error) await removeUploadedEntityImages(this.supabase, uploaded);
    return result;
  }

  /**
   * Verify the stored session without the request's own verification: `getUser()` sends the stored access token to Supabase Auth, and only a session that survives it is read.
   * @returns The verified user and the session read after it.
   */
  async #verifyOwnSession(): Promise<{ session: Session; user: User }> {
    const {
      data: { user },
      error: userError
    } = await this.supabase.auth.getUser();
    if (userError || !user) throw new Error('No active session');

    const {
      data: { session },
      error
    } = await this.supabase.auth.getSession();
    if (error || !session) throw new Error('No active session');
    return { session, user };
  }

  /**
   * The organization the identity registered in this project through an identity provider, and whether it is among the user's entities and has no name with text in the default locale.
   *
   * The entities are read only for an account whose app metadata names an identity provider, so any other account, an administrator's among them, makes no read and registered none. When they are read, a failed read or a malformed answer throws like any failed read and is never "registered none". An organization the user edits by any other grant is not the registered one and is never asked about.
   * @param identityProvider - The identity provider the verified user's `app_metadata` names, of any type.
   * @returns The registered organization's id, or `null`, and `true` for `ownOrganizationUnnamed` when that organization is listed and unnamed in the default locale.
   * @throws Error when the entities are read and cannot be read or do not have the expected shape.
   */
  async #ownOrganization(
    identityProvider: unknown
  ): Promise<{ ownOrganizationId: string | null; ownOrganizationUnnamed: boolean }> {
    const none = { ownOrganizationId: null, ownOrganizationUnnamed: false };
    if (typeof identityProvider !== 'string' || identityProvider.trim() === '') return none;
    const { data: listed, error } = await this.supabase.rpc('get_user_entities', { p_project_id: this.projectId });
    if (error) throw new Error(`getBasicUserData: could not read the user's entities: ${error.message}`);
    const ownId = parseRegisteredOrganization(listed);
    if (ownId === null) return none;
    const own = parseUserEntities(listed).find((entry) => entry.entity_type === 'organization' && entry.id === ownId);
    return {
      ownOrganizationId: ownId,
      ownOrganizationUnnamed: own?.entity_type === 'organization' && !hasDefaultLocaleName(own.name, this.defaultLocale)
    };
  }

  protected async _getUserEntities({ locale }: GetUserEntitiesOptions): DWReturnType<Array<UserEntity>> {
    const { data: listed, error } = await this.supabase.rpc('get_user_entities', {
      p_project_id: this.projectId
    });
    if (error) throw new Error(`Failed to list the user's entities: ${error.message}`);

    const effectiveLocale = locale ?? this.defaultLocale;
    // A malformed answer throws inside the narrowing, so it is a failed read and never an empty list.
    return parseUserEntities(listed).map((entry) => {
      const localized = localizeRow(entry, ['name', 'short_name'], effectiveLocale, this.defaultLocale);
      const table = ENTITY_TABLES[entry.entity_type];
      // The listed colour is painted by the entity list, so it is handed on as the public data's colours are: parsed, adjusted for contrast, and left out when it is not a colour.
      const color = shownColorsOf(entry.color, { column: `${table}.color`, id: entry.id });
      const shared = {
        id: entry.id,
        shortName: typeof localized.short_name === 'string' ? localized.short_name : undefined,
        image: imageOf(
          parseImageColumn(entry.image, constants.PUBLIC_SUPABASE_URL, { column: `${table}.image`, id: entry.id })
        ),
        color,
        confirmed: entry.confirmed
      };
      return entry.entity_type === 'candidate'
        ? { ...shared, type: entry.entity_type, firstName: entry.first_name, lastName: entry.last_name }
        : {
            ...shared,
            type: entry.entity_type,
            name: typeof localized.name === 'string' ? localized.name : ''
          };
    });
  }

  protected async _getEntityUserData<TNominations extends boolean | undefined>({
    type,
    id,
    loadNominations,
    locale,
    asAdmin
  }: GetEntityUserDataOptions<TNominations>): DWReturnType<EntityUserData<TNominations> | undefined> {
    const served = servedEntityType(type);
    const table = ENTITY_TABLES[served];

    // The read answers with no row, and no error, for an entity that is not the caller's. That is a different fact from a failed read, so it resolves with no value rather than rejecting. The administrator's read answers the same way for an entity outside the projects the caller administers, and also states the entity's confirmation.
    const { data: entityRow, error } = await (asAdmin
      ? this.supabase
          .rpc('admin_get_entity_user_data', { p_project_id: this.projectId, p_entity_type: type, p_entity_id: id })
          .maybeSingle()
      : this.supabase
          .rpc('get_entity_user_data', { p_project_id: this.projectId, p_entity_type: type, p_entity_id: id })
          .maybeSingle());
    if (error) throw new Error(`Failed to load entity data: ${error.message}`);
    if (!entityRow) return undefined;

    // The RPC takes this adapter's project as a required `p_project_id` and answers only for entities the caller holds an editor grant on in it. The returned row's own `project_id` is still compared here, as defence in depth: a mismatch stops the read rather than rendering another project's entity.
    //
    // Neither uuid is interpolated. The message names the condition, which is what an operator needs to act on; the pair of ids is exactly what a deployment in this state should not be putting into logs and error reporters.
    if (entityRow.project_id !== this.projectId)
      throw new Error(
        'getEntityUserData: the authenticated entity belongs to a different project than this deployment is configured for. Check PUBLIC_PROJECT_ID against the account this session was issued for.'
      );

    // The version every write of the entity carries. It is handed on exactly as received and compared by the database, never parsed here.
    const version: unknown = entityRow.updated_at;
    if (typeof version !== 'string' || version === '')
      throw new Error('getEntityUserData: the entity row holds no version, so no write of it could be made');

    const effectiveLocale = locale ?? this.defaultLocale;
    const mapped = toDataObject(entityRow as Record<string, unknown>, effectiveLocale, this.defaultLocale);

    const entity = {
      ...mapped,
      type,
      id: entityRow.id,
      // The entity's editor reading their OWN stored answers collapses malformed to empty here, deliberately, unlike the post-RPC read-back below: branching on `.status` here would be a UI decision. The collapse loses little, because partial preserve keeps the valid question ids and drops only the offending ones, and `parseAnswersColumn` reports the degradation at `error`.
      answers: answersOf(parseAnswersColumn(entityRow.answers, { column: `${table}.answers`, id: entityRow.id })) ?? {},
      // Parsed as the read-back after a write parses it, so the store compares and stages only a validated colour.
      color: colorOf(parseColorColumn(entityRow.color, { column: `${table}.color`, id: entityRow.id })),
      image: imageOf(
        parseImageColumn(entityRow.image, constants.PUBLIC_SUPABASE_URL, {
          column: `${table}.image`,
          id: entityRow.id
        })
      ),
      ...('confirmed' in entityRow && typeof entityRow.confirmed === 'boolean' && { confirmed: entityRow.confirmed })
    } as LocalizedEntityData;

    // The names by locale, read from the same row for an entity type whose name is a localized column. The mapping above has already reduced each to one locale's text.
    const localizedNames: LocalizedEntityNames | undefined = LOCALIZED_NAME_TYPES.has(served)
      ? {
          name: localizedStringOf(
            parseLocalizedStringColumn(entityRow.name, { column: `${table}.name`, id: entityRow.id })
          ),
          shortName: localizedStringOf(
            parseLocalizedStringColumn(entityRow.short_name, { column: `${table}.short_name`, id: entityRow.id })
          )
        }
      : undefined;

    let nominations: Array<EntityNomination> | undefined;
    if (loadNominations) {
      // The one read of an entity's nominations. It takes this adapter's project, and answers for an entity the caller edits in it and for no other.
      const { data: listed, error: nominationsError } = await (asAdmin
        ? this.supabase.rpc('admin_get_entity_nominations', {
            p_project_id: this.projectId,
            p_entity_type: served,
            p_entity_id: entityRow.id
          })
        : this.supabase.rpc('get_entity_nominations', {
            p_project_id: this.projectId,
            p_entity_type: served,
            p_entity_id: entityRow.id
          }));
      if (nominationsError) throw new Error(`Failed to load nominations: ${nominationsError.message}`);

      // A malformed answer throws inside the narrowing, so it is a failed read and never an empty list.
      const rows = parseEntityNominations(listed);
      // A refused nominations read and a missing entity row are one outcome: the backend holds no such entity for this user. An empty list would say instead that the user's own entity has no nomination.
      if (rows === null) return undefined;
      nominations = rows.map((row) => entityNominationOf(row, effectiveLocale, this.defaultLocale));
    }

    return { entity, ...(localizedNames && { localizedNames }), nominations, version } as EntityUserData<TNominations>;
  }

  ////////////////////////////////////////////////////////////////////
  // ANSWER/PROPERTY METHODS
  ////////////////////////////////////////////////////////////////////

  protected async _setAnswers({
    target: { type, id },
    answers,
    expectedVersion,
    overwrite
  }: SetAnswersOptions & { overwrite: boolean }): DWReturnType<SetAnswersResult> {
    const table = entityTableOf(type);

    // Process answers: detect File objects and upload to Storage
    const processedAnswers: Record<string, unknown> = {};
    // Every file uploaded for this write, removed again when the write does not land.
    const uploaded: Array<string> = [];

    const { data, error } = await this.#removingUploadsUnlessStored(uploaded, async () => {
      for (const [questionId, answer] of Object.entries(answers)) {
        if (answer === null) {
          processedAnswers[questionId] = null;
          continue;
        }
        // Check if answer value contains a File object (SSR-safe guard)
        if (answer?.value != null && typeof File !== 'undefined' && answer.value instanceof File) {
          const storagePath = await uploadEntityImage({
            client: this.supabase,
            projectId: this.projectId,
            table,
            id,
            file: answer.value as File
          });
          uploaded.push(storagePath);
          // Replace File with StoredImage-compatible path object
          processedAnswers[questionId] = { ...answer, value: { path: storagePath } };
        } else {
          processedAnswers[questionId] = answer;
        }
      }

      // The RPC writes only the table the entity type names.
      return this.supabase.rpc('upsert_answers', {
        p_entity_type: type,
        p_entity_id: id,
        // reason: processedAnswers is jsonb-safe at runtime (File values already replaced with { path } in the loop above); LocalizedAnswer.value's static AnswerValue/File union can't be expressed as Json without a runtime transform.
        p_answers: processedAnswers as Json,
        p_expected_version: expectedVersion,
        p_overwrite: overwrite
      });
    });
    if (error) {
      // The lock's refusal is an error of its own, which a page shows as the lock. Its raised text names the function and is not passed on.
      if (isAnswersLockedRefusal(error)) throw new AnswersLockedError();
      // A write over a newer row stored nothing; the caller keeps what it sent and reads the entity again.
      if (isEntityChangedRefusal(error)) return { type: 'changed' };
      throw new Error(`setAnswers: ${error.message}`);
    }
    // The reply is `{ answers, updated_at }`. A reply without a version leaves the write as unverified as a malformed one.
    const reply = data !== null && typeof data === 'object' && !Array.isArray(data) ? data : undefined;
    const version = typeof reply?.updated_at === 'string' && reply.updated_at !== '' ? reply.updated_at : undefined;
    // The RPC hands back the whole answers blob it just wrote, which is the same unvalidated jsonb shape a read returns, so it is validated on the way back in rather than asserted.
    //
    // A status BRANCH, not a collapse. Coalescing the outcome's value to an empty object would turn a malformed read-back into an empty answers map — TRUTHY, and therefore indistinguishable from an entity that legitimately has no answers. That map would pass the store's nullish guard and be merged, and the candidate's edit buffer would be cleared on the strength of a state that was never verified.
    //
    // `absent` joins `malformed` deliberately. From the caller's point of view they are the same fact — the adapter cannot confirm what was stored — and only `ok` licenses a caller to treat the write as verified. `answersOf` is NOT used here for that reason: this site acts on `.status` rather than collapsing it.
    //
    // The `error` record naming the column, the row id and the issue paths is emitted inside `parseAnswersColumn`, so nothing is logged here; a second record would double-report one failure.
    const readBack = parseAnswersColumn(reply?.answers ?? null, { column: 'upsert_answers.result', id });
    if (readBack.status === 'ok' && version !== undefined) return { type: 'saved', answers: readBack.value, version };
    return { type: 'saved', answers: UNVERIFIED_ANSWERS, version };
  }

  protected async _updateEntityProperties({
    target: { type, id },
    properties: given,
    locale,
    expectedVersion
  }: SetPropertiesOptions): DWReturnType<UpdateEntityPropertiesResult> {
    const served = servedEntityType(type);
    const table = ENTITY_TABLES[served];
    // Every given property is checked against the target type's list, and every value is brought to its stored form, before anything is sent: a refused call uploads nothing.
    const columns = writableColumnsOf(served, given);
    const properties: AnyEditableProps = given;
    const updateFields: Record<string, unknown> = {};
    for (const [property, column] of columns) {
      switch (property) {
        case 'name':
        case 'shortName':
          updateFields[column] = storedNameOf(property, properties[property]);
          break;
        case 'color':
          updateFields[column] = storedColorOf(properties.color);
          break;
        case 'firstName':
        case 'lastName':
          updateFields[column] = storedPersonNameOf(property, properties[property]);
          break;
      }
    }

    // `null` clears the image column, and the database then deletes the stored file the row no longer names. Any other image is a new file: it is uploaded to Storage through the same helper `_setAnswers` uses, and the column stores the path. A stored image is never written back here. An image whose file is not a `File` is refused before anything is uploaded or written.
    const { image } = properties;
    const imageColumn = columns.get('image');
    // The file uploaded for this write, removed again when the write does not land.
    const uploaded: Array<string> = [];
    if (image === null && imageColumn) {
      updateFields[imageColumn] = null;
    } else if (image && imageColumn) {
      const file = typeof File !== 'undefined' && image.file instanceof File ? image.file : undefined;
      if (!file) throw new Error('updateEntityProperties: the image carries no file');
      const path = await uploadEntityImage({ client: this.supabase, projectId: this.projectId, table, id, file });
      uploaded.push(path);
      updateFields[imageColumn] = { path };
    }

    // One call writes every column given, while the row still holds the version the edit was made on, and answers the same columns as stored: the caller merges the result into the entity it holds, so the result must be what is stored and never a fabricated value.
    const { data: reply, error } = await this.#removingUploadsUnlessStored(uploaded, () =>
      this.supabase.rpc('update_entity_properties', {
        p_entity_type: served,
        p_entity_id: id,
        // reason: every value was brought to its stored JSON form above; the record's `unknown` values cannot be expressed as `Json` without a runtime transform.
        p_properties: updateFields as Json,
        p_expected_version: expectedVersion
      })
    );
    if (error) {
      // Each refusal is a result the caller shows in its own words. The raised text names the row and both values, and is not returned.
      if (isNameRefusal(error)) return { type: 'nameRefused' };
      if (isAnswersLockedRefusal(error)) return { type: 'locked' };
      if (isEntityChangedRefusal(error)) return { type: 'changed' };
      throw new Error(`updateEntityProperties: ${error.message}`);
    }
    const data: Partial<Record<string, Json>> =
      reply !== null && typeof reply === 'object' && !Array.isArray(reply) ? reply : {};
    const version = data.updated_at;
    if (typeof version !== 'string' || version === '')
      throw new Error('updateEntityProperties: the reply holds no version of the stored row');

    const effectiveLocale = locale ?? this.defaultLocale;
    const saved: AnySavedProps = {};
    const localizedNames: Partial<LocalizedEntityNames> = {};
    for (const [property, column] of columns) {
      const stored = data[column];
      const source = { column: `${table}.${column}`, id };
      switch (property) {
        case 'image':
          saved.image = imageOf(parseImageColumn(stored, constants.PUBLIC_SUPABASE_URL, source)) ?? null;
          break;
        case 'name':
          localizedNames.name = localizedStringOf(parseLocalizedStringColumn(stored, source));
          saved.name = getLocalized(localizedNames.name, effectiveLocale, this.defaultLocale) ?? '';
          break;
        case 'shortName':
          localizedNames.shortName = localizedStringOf(parseLocalizedStringColumn(stored, source));
          saved.shortName = getLocalized(localizedNames.shortName, effectiveLocale, this.defaultLocale);
          break;
        case 'color':
          saved.color = colorOf(parseColorColumn(stored, source));
          break;
        case 'firstName':
        case 'lastName':
          saved[property] = typeof stored === 'string' ? stored : '';
          break;
      }
    }
    return { type: 'saved', properties: saved, localizedNames, version };
  }

  protected async _setEntityNominations({
    target: { type, id },
    nominations,
    readFrom
  }: SetEntityNominationsOptions): DWReturnType<SetEntityNominationsResult> {
    const served = servedEntityType(type);
    // The one statement of the write. The function applies the whole set in one transaction under the caller's own row-level security, so nothing is written to the nominations table from here. It compares the stored nominations with the ones the set was computed from before it writes anything.
    const { data, error } = await this.supabase.rpc('set_entity_nominations', {
      p_entity_type: served,
      p_entity_id: id,
      p_nominations: nominations.map(nominationArgumentOf),
      p_expected_versions: Object.fromEntries(
        readFrom.filter((nomination) => nomination.writable).map((nomination) => [nomination.id, nomination.updatedAt])
      )
    });
    if (error) {
      // Each of the five refusals is a result the caller shows in its own words. The raised text names a function, or a limit and the caller's count, and is not returned.
      if (isAnswersLockedRefusal(error)) return { type: 'refused', reason: 'answersLocked' };
      if (isNominationsLockedRefusal(error)) return { type: 'refused', reason: 'nominationsLocked' };
      if (isChangedRefusal(error)) return { type: 'refused', reason: 'changed' };
      if (isListedUnderRefusal(error)) return { type: 'refused', reason: 'hasCandidates' };
      if (isPendingCapRefusal(error)) return { type: 'refused', reason: 'tooManyPending' };
      throw new Error(`setEntityNominations: ${error.message}`);
    }
    // An answer that cannot be read throws inside the narrowing: the counts are never made up.
    const counts = parseSetEntityNominationsAnswer(data);
    return {
      type: 'saved',
      inserted: counts.inserted,
      updated: counts.updated,
      deleted: counts.deleted,
      unchanged: counts.unchanged,
      parentsCreated: counts.parents_created
    };
  }

  protected async _getNominationParentOptions({
    target: { type, id },
    contests,
    locale,
    asAdmin
  }: GetNominationParentOptionsOptions): DWReturnType<Array<NominationParentOption> | undefined> {
    const served = servedEntityType(type);
    // The one read of the options. It takes this adapter's project, and answers for an entity the caller edits in it, or with `asAdmin` for an entity of a project the caller administers, and for no other.
    const pContests = contests.map(({ electionId, constituencyId }) => ({
      election_id: electionId,
      constituency_id: constituencyId
    }));
    const { data, error } = await (asAdmin
      ? this.supabase.rpc('admin_get_nomination_parent_options', {
          p_project_id: this.projectId,
          p_entity_type: served,
          p_entity_id: id,
          p_contests: pContests
        })
      : this.supabase.rpc('get_nomination_parent_options', {
          p_project_id: this.projectId,
          p_entity_type: served,
          p_entity_id: id,
          p_contests: pContests
        }));
    if (error) throw new Error(`getNominationParentOptions: ${error.message}`);

    // A malformed answer throws inside the narrowing, so it is a failed read and never an empty list.
    const rows = parseNominationParentOptions(data);
    // A refused read is not an empty list: an empty list says that the project lists nothing the entity may be nominated under.
    if (rows === null) return undefined;
    return rows.map((row) => nominationParentOptionOf(row, locale, this.defaultLocale));
  }

  ////////////////////////////////////////////////////////////////////
  // NAME-CHANGE REQUESTS AND NOTICES
  ////////////////////////////////////////////////////////////////////

  /**
   * Record a name-change request of a confirmed entity the caller edits.
   * @param opts - The entity and the names asked for.
   * @returns `ok` with the request's id and exact version, `locked`, `not-confirmed`, `forbidden`, or a failure.
   */
  protected async _requestNameChange({
    type,
    id,
    names
  }: RequestNameChangeOptions): DWReturnType<RequestNameChangeResult> {
    const { data, error } = await this.supabase.rpc('request_entity_name_change', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_entity_id: id,
      p_names: names
    });
    if (error) {
      if (isAnswersLockedRefusal(error)) return { type: 'locked' };
      if (error.code === REFUSAL_CODES.nameRequestNotConfirmed) return { type: 'not-confirmed' };
      log.warn(NOTICE_CALL_FAILURE_MESSAGE, { call: 'request_entity_name_change', code: error.code });
      if (error.code === FORBIDDEN_CODE) return { type: 'forbidden' };
      return { type: 'failure' };
    }
    const reply = NameChangeRequestReplySchema.safeParse(data);
    if (!reply.success) return reportReplyFailure('request_entity_name_change', reply.error);
    return { type: 'ok', id: reply.data.id, version: reply.data.updated_at };
  }

  /**
   * Read an entity's pending name request and notices, as its editor or, with `asAdmin`, as an administrator of the project.
   * @param opts - The entity and whether to read as an administrator.
   * @returns The notices, or `undefined` for a refused read.
   * @throws Error when the read fails or its answer does not match the schema; the message names the paths, never a value.
   */
  protected async _getNotices({ type, id, asAdmin }: GetNoticesOptions): DWReturnType<EntityNotices | undefined> {
    const { data, error } = await (asAdmin
      ? this.supabase.rpc('admin_get_entity_notices', {
          p_project_id: this.projectId,
          p_entity_type: type,
          p_entity_id: id
        })
      : this.supabase.rpc('get_entity_notices', {
          p_project_id: this.projectId,
          p_entity_type: type,
          p_entity_id: id
        }));
    if (error) throw new Error(`getNotices: ${error.message}`);
    // A refused read is NULL, never an empty projection, so a caller does not show another entity's state as none.
    if (data === null) return undefined;
    return parseRpcAnswer(EntityNoticesSchema, data, asAdmin ? 'admin_get_entity_notices' : 'get_entity_notices');
  }

  /**
   * Dismiss one decided notice of an entity the caller edits.
   * @param requestId - The notice.
   * @returns `ok`, or a failure for a refused or failed write.
   */
  protected async _dismissNotice(requestId: string): DWReturnType<DismissNoticeResult> {
    const { error } = await this.supabase.rpc('dismiss_contestant_notice', {
      p_project_id: this.projectId,
      p_request_id: requestId
    });
    if (!error) return { type: 'ok' };
    log.warn(NOTICE_CALL_FAILURE_MESSAGE, { call: 'dismiss_contestant_notice', code: error.code });
    return { type: 'failure' };
  }
}

/**
 * The colours an entity is shown in, from its stored colour: parsed and adjusted for contrast, as the public data's are.
 * @param stored - The unvalidated value of the entity's colour.
 * @param source - The column and row the value came from, for the failure record.
 * @returns The colours, or nothing for an entity with no colour and for a stored value that is not a colour.
 */
function shownColorsOf(stored: Json, source: ParseSource): Colors | undefined {
  const storedColor = colorOf(parseColorColumn(stored, source));
  const color = storedColor ? ensureColors(storedColor) : undefined;
  return color?.normal ? color : undefined;
}

/**
 * Record a reply that did not match its schema, by the call and the refused paths alone, and answer the failure.
 * @param call - The RPC the reply came from.
 * @param error - The zod error.
 * @returns The failure arm.
 */
function reportReplyFailure(call: string, error: z.ZodError): { type: 'failure' } {
  log.warn(NOTICE_CALL_FAILURE_MESSAGE, {
    call,
    code: 'reply',
    paths: error.issues.map((issue) => issue.path.join('.'))
  });
  return { type: 'failure' };
}

/**
 * Narrow an entity type to one the application serves.
 * @param type - Any entity type.
 * @returns The same type, known to be served.
 * @throws Error naming the type when the application does not serve it.
 */
function servedEntityType(type: EntityType): ServedEntityType {
  const served = SERVED_ENTITY_TYPES.find((candidate) => candidate === type);
  if (!served) throw new Error(`Unsupported entity type: ${type}`);
  return served;
}

/**
 * One nomination of an entity in the form its editor is shown it, from the row the nominations read states it in.
 * @param row - The narrowed row.
 * @param locale - The locale the election's, the constituency's and the parent's names are translated to.
 * @param defaultLocale - The locale a name is read in when it has no entry for `locale`.
 * @returns The nomination. A name no locale holds is empty, a round that is not stored is 1, a symbol that is not stored is empty, and custom data that is not an object is `null`.
 */
function entityNominationOf(row: EntityNominationRow, locale: string, defaultLocale: string): EntityNomination {
  const names = localizeRow(row, ['election_name', 'constituency_name'], locale, defaultLocale);
  const parentNames = row.parent ? localizeRow(row.parent, ['name', 'short_name'], locale, defaultLocale) : undefined;
  const customData = row.custom_data;
  return {
    id: row.id,
    electionId: row.election_id,
    electionName: typeof names.election_name === 'string' ? names.election_name : '',
    constituencyId: row.constituency_id,
    constituencyName: typeof names.constituency_name === 'string' ? names.constituency_name : '',
    electionRound: row.election_round ?? 1,
    electionSymbol: row.election_symbol ?? '',
    confirmed: row.confirmed,
    customData: typeof customData === 'object' && customData !== null && !Array.isArray(customData) ? customData : null,
    updatedAt: row.updated_at,
    writable: row.writable,
    ...(row.parent &&
      parentNames && {
        parent: {
          entityType: row.parent.entity_type,
          entityId: row.parent.entity_id,
          name: typeof parentNames.name === 'string' ? parentNames.name : '',
          ...(typeof parentNames.short_name === 'string' && { shortName: parentNames.short_name })
        }
      })
  };
}

/**
 * The table an entity of the given type is stored in.
 * @param type - Any entity type.
 * @returns The table's name, which is also the entity's folder segment in Storage.
 * @throws Error naming the type when the application does not serve it.
 */
function entityTableOf(type: EntityType): EntityTable {
  return ENTITY_TABLES[servedEntityType(type)];
}

/**
 * Whether a failed write was refused because the project's contestant editing is locked.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isAnswersLockedRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.answersLocked;
}

/**
 * Whether a failed write of an entity's nominations was refused because the project's nominations alone are locked.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isNominationsLockedRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.nominationsLocked;
}

/**
 * The column each given property of an entity is stored in.
 * @param type - The served type of the target entity.
 * @param properties - The properties of a write. A member that is `undefined` is not given.
 * @returns The given properties with their columns, in the order of the type's entry in {@link ENTITY_PROPERTY_COLUMNS}.
 * @throws Error naming the property and the entity type when a given property is not one the type's editor may write.
 */
function writableColumnsOf(
  type: ServedEntityType,
  properties: SetPropertiesOptions['properties']
): Map<EditableEntityProperty, string> {
  const writable: Partial<Record<EditableEntityProperty, string>> = ENTITY_PROPERTY_COLUMNS[type];
  const given = Object.entries(properties)
    .filter(([, value]) => value !== undefined)
    .map(([property]) => property);
  for (const property of given)
    if (!Object.hasOwn(writable, property))
      throw new Error(
        `updateEntityProperties: the property '${property}' cannot be written for an entity of type '${type}'`
      );
  const columns = new Map<EditableEntityProperty, string>();
  for (const [property, column] of Object.entries(writable))
    if (given.includes(property)) columns.set(property as EditableEntityProperty, column);
  return columns;
}

/**
 * The form a locale-keyed name is stored in.
 * @param property - The name of the property, for the error.
 * @param value - The name by locale, or `null`.
 * @returns The name with its entries trimmed and its blank entries left out, or `null` when no entry is left.
 * @throws Error naming the property when the value is neither `null` nor an object of entries.
 */
function storedNameOf(property: string, value: LocalizedString | null | undefined): LocalizedString | null {
  if (value != null && (typeof value !== 'object' || Array.isArray(value)))
    throw new Error(`updateEntityProperties: the property '${property}' must be an object of texts by locale, or null`);
  return normalizeLocalizedName(value);
}

/**
 * The form an entity's colour is stored in: the one colour as lowercase `#rrggbb` under `normal`, and nothing else.
 * @param value - The colour, or `null` to clear it.
 * @returns The colour to store, or `null`.
 * @throws Error naming the property when the value is neither `null` nor an object holding a hex colour under `normal` alone.
 */
function storedColorOf(value: EditableEntityColor | null | undefined): EditableEntityColor | null {
  if (value == null) return null;
  const normal: unknown = typeof value === 'object' ? value.normal : undefined;
  const hex = typeof normal === 'string' && STORED_HEX_COLOR.test(normal) ? toHexColor(normal) : undefined;
  if (!hex || Object.keys(value).length !== 1)
    throw new Error(
      "updateEntityProperties: the property 'color' must be null or hold a hex colour, '#' and three or six hexadecimal digits, under 'normal' alone"
    );
  return { normal: hex };
}

/**
 * The form a person's name is stored in.
 * @param property - The name of the property, for the error.
 * @param value - The name.
 * @returns The name without surrounding whitespace.
 * @throws Error naming the property when the value is not text.
 */
function storedPersonNameOf(property: string, value: string | undefined): string {
  if (typeof value !== 'string') throw new Error(`updateEntityProperties: the property '${property}' must be text`);
  return value.trim();
}

/**
 * Whether a failed write was refused because it changes a name of a confirmed entity.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isNameRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.nameImmutable;
}

/**
 * One nomination an entity is to have, in the keys `public.set_entity_nominations` reads an object of its set in.
 * @param nomination - The nomination.
 * @returns The object to send. It carries an `id` only for a nomination that has one, because the function refuses an `id` that is stated and is no id.
 */
function nominationArgumentOf(nomination: DesiredNomination): Record<string, string | Record<string, string>> {
  return {
    ...(nomination.id !== undefined && { id: nomination.id }),
    election_id: nomination.electionId,
    constituency_id: nomination.constituencyId,
    election_symbol: nomination.electionSymbol,
    parent: parentArgumentOf(nomination.parent)
  };
}

/**
 * What one nomination stands under, in the keys `public.set_entity_nominations` reads a parent in.
 * @param parent - The choice.
 * @returns The object to send. Only a parent that names an entity or a typed name carries more than its kind.
 */
function parentArgumentOf(parent: NominationParentChoice): Record<string, string> {
  if (parent.kind === 'entity')
    return { kind: parent.kind, entity_type: parent.entityType, entity_id: parent.entityId };
  if (parent.kind === 'other') return { kind: parent.kind, name: parent.name };
  return { kind: parent.kind };
}

/**
 * Whether a failed write of an entity's nominations was refused because the nominations the set was computed from have changed since they were read.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isChangedRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.nominationsChanged;
}

/**
 * Whether a failed write of an entity's nominations was refused because a nomination it removes or moves has other nominations listed under it.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isListedUnderRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.listedUnder;
}

/**
 * Whether a failed answer or property write was refused because the entity row has been written since the version the write carried.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isEntityChangedRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.entityChanged;
}

/**
 * Whether a failed write of an entity's nominations was refused because the caller holds too many unconfirmed parent nominations.
 * @param error - The error the write answered with.
 * @returns `true` for that refusal and for no other failure.
 */
function isPendingCapRefusal(error: { code?: string }): boolean {
  return error.code === REFUSAL_CODES.pendingParentCap;
}

/**
 * One entity a nomination may be placed under, as the entity data a `DataRoot` is given, from the row the options read states it in.
 * @param row - The narrowed row.
 * @param locale - The locale the entity's names are translated to.
 * @param defaultLocale - The locale a name is read in when it has no entry for `locale`.
 * @returns The option. A name no locale holds is empty, and a short name, a colour and an image that are not stored are left out.
 */
function nominationParentOptionOf(
  row: NominationParentOptionRow,
  locale: string,
  defaultLocale: string
): NominationParentOption {
  const names = localizeRow(row, ['name', 'short_name'], locale, defaultLocale);
  const image = imageOf(
    parseImageColumn(row.image, constants.PUBLIC_SUPABASE_URL, {
      column: 'get_nomination_parent_options.image',
      id: row.id
    })
  );
  const color = shownColorsOf(row.color, { column: 'get_nomination_parent_options.color', id: row.id });
  return {
    entity: {
      type: row.entity_type,
      id: row.id,
      name: typeof names.name === 'string' ? names.name : '',
      ...(typeof names.short_name === 'string' && { shortName: names.short_name }),
      ...(image && { image }),
      ...(color && { color })
    },
    nominatedIn: row.nominated.map((contest) => ({
      electionId: contest.election_id,
      constituencyId: contest.constituency_id
    }))
  };
}
