/**
 * The identity provider's callback: the provider redirects the browser here after identification, with an authorization code or an error in the query string.
 *
 * A request that names no project answers 404 before anything else.
 *
 * 1. An error the provider reports is mapped to a code first — its cancel to `cancelled`, every other value to `provider_error` — so no value the provider chose reaches an address. The flow cookies are cleared.
 * 2. A callback with no code is `missing_code`, and the flow cookies are cleared.
 * 3. The browser-bound proof is demanded: a `state` equal to the `oidc_state` cookie. A callback without it is `invalid_state`, before any token request, and the flow cookies are cleared.
 * 4. The state's signed claims are demanded: it must verify under `IDENTITY_CALLBACK_SERVER_SECRET`, unexpired, and name this request's origin and project. Anything else is `invalid_state`, before any token request, and the flow cookies are cleared. An unset secret, or a project-resolution configuration that cannot be used, is `configuration_error` and nothing is exchanged.
 * 5. The code is exchanged for an id_token with `oidcRedirectUri`, the redirect the authorize step named: this callback's own address in `single` mode, the central host's callback in `host` mode. The token's claims are verified. A rejected token is `invalid_token`; any other failure of the exchange is `token_exchange_failed`.
 * 6. For a registration, the entity type the flow was started for is checked against the registration matrix again, over the application settings read anonymously as the authorize endpoint reads them, by the function that endpoint decides by (`identityProviderEntityType`): a named type must be served and allow the provider's mode, an absent one is taken only when exactly one served type allows it, and while answers are locked every type is refused. A refusal is `mode_not_allowed`; a failed settings read is `registration_failed`. A flow the authorize endpoint started as a sign-in, which its intent cookie records, skips this step: it creates nothing, so neither the registration modes nor the answers lock refuse it.
 * 7. The `identity-callback` Edge Function is invoked with the id_token, the project and the type, or for a sign-in with the intent `sign_in` and no type, and with this server's secret in the credential header: the function answers this server alone. For a registration it decides again, finds or creates the account and its entity, and answers one closed `result` with a sign-in token; for a sign-in it signs in the account the identity already has, or answers `no_account`, which is reported as `no_account`. A failed answer is mapped to a code by `oidcErrorFromFunction`; a malformed project, and an unset secret, are `configuration_error`, and nothing is invoked.
 * 8. The session is established on this request's own client by verifying the function's token. A failure is `registration_failed`. Once it is set, and not before, every count of the logout modal the request carries is withdrawn in this response, so that no count a closed tab left can end the session just signed in. Every earlier failure leaves the count in place, because it signs nobody in.
 * 9. For a registration, the arrival marker is set as an httpOnly cookie, `created` when the function made the account's entity and `existing` when it found one; a sign-in sets none. The browser is sent to the Contestant App's root, where the protected layout shows what the account still lacks.
 *
 * The id_token never reaches the browser: it is exchanged and handed on within this request. The entity type, intent and locale cookies the authorize endpoint set are read once and deleted on every path, the successful one included. Every address this route sends the browser to is in the recorded locale when the project offers it, and otherwise in the request's own, so a user who started in one locale returns in it.
 *
 * Every failure redirects to the identity provider's error screen with one code of `OIDC_ERROR`, which the screen shows as one of four classes. Idura's flow (JAR + private_key_jwt) lands here.
 */

import { log } from '@openvaa/app-shared';
import { error, redirect } from '@sveltejs/kit';
import { OIDC_ERROR, oidcErrorFromProvider } from '#contestant/utils/oidcError.ts';
import { identityProviderEntityType } from '#contestant/utils/registrationOffer.ts';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import { formatOidcFailure } from '#lib/api/utils/auth/oidcFailure.ts';
import { getActiveProvider } from '#lib/api/utils/auth/providers/index.ts';
import { COOKIE, OIDC_FLOW_COOKIE_OPTIONS } from '#lib/cookies/index.ts';
import { isProjectLocale } from '#lib/i18n/index.ts';
import { buildRoute } from '#lib/routes/index.ts';
import { errorName, invokeIdentityCallback } from '#lib/server/auth/identityCallback.ts';
import { withdrawLogoutDeadline } from '#lib/server/auth/logoutDeadline.ts';
import { oidcRedirectUri } from '#lib/server/auth/oidcRedirectUri.ts';
import { verifyOidcState } from '#lib/server/auth/oidcState.ts';
import { constants } from '#lib/server/constants.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import type { ContestantAppSettingsInput } from '@openvaa/app-shared';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import type { OidcError } from '#contestant/utils/oidcError.ts';
import type { IdentityCallbackIntent } from '#lib/server/auth/identityCallback.ts';

/** The value of the intent cookie that marks a flow started to sign in. */
const SIGN_IN_INTENT = 'sign_in';

/** The operator's cause for an unset server secret, logged with `configuration_error`. */
const SECRET_UNSET_CAUSE = 'IDENTITY_CALLBACK_SERVER_SECRET unset on the frontend server';

export async function GET(event: RequestEvent): Promise<never> {
  const { url, cookies, request, fetch, locals } = event;
  const { projectId } = locals;
  if (projectId === undefined) error(404);
  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');
  const errorParam = url.searchParams.get('error');

  // The entity type, the intent and the locale the flow was started with select for this one return alone, so each is read once and removed on every path.
  const requestedType = cookies.get(COOKIE.oidcEntityType);
  cookies.delete(COOKIE.oidcEntityType, { path: '/' });
  const signIn = cookies.get(COOKIE.oidcIntent) === SIGN_IN_INTENT;
  cookies.delete(COOKIE.oidcIntent, { path: '/' });
  const locale = flowLocale(cookies.get(COOKIE.oidcLocale), locals.currentLocale);
  cookies.delete(COOKIE.oidcLocale, { path: '/' });

  if (errorParam) {
    clearFlowCookies(cookies);
    throw redirect(303, errorScreen(oidcErrorFromProvider(errorParam), locale));
  }

  if (!code) {
    clearFlowCookies(cookies);
    throw redirect(303, errorScreen(OIDC_ERROR.missingCode, locale));
  }

  try {
    // The cookie binds this callback to the browser that started the flow. A missing proof has no legitimate case: the authorize step always leaves the state cookie behind in this browser, so its absence means the code was started elsewhere -- the login-CSRF shape, where an attacker hands their own code to a victim -- or the flow cookie expired. Either way the code is not redeemed.
    const storedState = cookies.get(COOKIE.oidcState);
    if (!storedState || !returnedState || returnedState !== storedState) {
      clearFlowCookies(cookies);
      throw redirect(303, errorScreen(OIDC_ERROR.invalidState, locale));
    }
    cookies.delete(COOKIE.oidcState, { path: '/' });

    // The signed claims bind the flow to the tenant host and the project it started on, so a state one tenant issued cannot be redeemed on another.
    const serverSecret = constants.IDENTITY_CALLBACK_SERVER_SECRET;
    if (serverSecret.trim() === '') {
      clearFlowCookies(cookies);
      log.error(
        `[oidc/callback] Registration through identity-callback failed: ${OIDC_ERROR.configurationError} (${SECRET_UNSET_CAUSE})`
      );
      throw redirect(303, errorScreen(OIDC_ERROR.configurationError, locale));
    }
    const verified = await verifyOidcState(serverSecret, returnedState);
    if (!verified.ok || verified.claims.origin !== url.origin || verified.claims.projectId !== projectId) {
      clearFlowCookies(cookies);
      throw redirect(303, errorScreen(OIDC_ERROR.invalidState, locale));
    }

    const resolution = projectResolution();
    if (resolution.mode === 'unusable') {
      clearFlowCookies(cookies);
      log.error(`[oidc/callback] Callback refused: ${OIDC_ERROR.configurationError} (project resolution unusable)`);
      throw redirect(303, errorScreen(OIDC_ERROR.configurationError, locale));
    }
    const redirectUri = oidcRedirectUri({ resolution, url });

    const provider = getActiveProvider();

    const { idToken } = await provider.exchangeCodeForToken({
      authorizationCode: code,
      redirectUri
    });

    const claims = await provider.getIdTokenClaims(idToken);
    if (!claims.success) {
      // The log names the failure's code, resolved by `formatOidcFailure` to the stage it failed at and a fixed operator hint, and the provider type; it interpolates no value of the token or the error. The address carries only the coarse `invalid_token`.
      log.error(`[oidc/callback] ID token claims rejected; ${formatOidcFailure(claims.error.code, provider.type)}`);
      throw redirect(303, errorScreen(OIDC_ERROR.invalidToken, locale));
    }

    // The authorize endpoint stores a nonce for Idura; it is cleared here.
    const storedNonce = cookies.get(COOKIE.oidcNonce);
    if (storedNonce) {
      cookies.delete(COOKIE.oidcNonce, { path: '/' });
    }

    throw redirect(
      303,
      await signInThroughIdentityCallback({
        idToken,
        signIn,
        requestedType,
        cookies,
        request,
        url,
        fetch,
        locals,
        projectId,
        locale
      })
    );
  } catch (e) {
    // A SvelteKit redirect is thrown as an exception, and is passed on.
    if (e && typeof e === 'object' && 'status' in e && 'location' in e) {
      throw e;
    }
    log.error('[oidc/callback] Callback token exchange failed', { err: e });
    throw redirect(303, errorScreen(OIDC_ERROR.tokenExchangeFailed, locale));
  }
}

/**
 * The locale the flow lands in: the one the authorize endpoint recorded when the project offers it, otherwise the request's own.
 * @param recorded - The value of the flow's locale cookie, if any.
 * @param current - The locale this request was resolved to.
 */
function flowLocale(recorded: string | undefined, current: string): string {
  return isProjectLocale(recorded) ? recorded : current;
}

/**
 * Clear every cookie an authorization flow leaves behind, so a rejected callback cannot be retried against the same flow state.
 */
function clearFlowCookies(cookies: Cookies): void {
  cookies.delete(COOKIE.oidcState, { path: '/' });
  cookies.delete(COOKIE.oidcNonce, { path: '/' });
  cookies.delete(COOKIE.oidcEntityType, { path: '/' });
  cookies.delete(COOKIE.oidcIntent, { path: '/' });
  cookies.delete(COOKIE.oidcLocale, { path: '/' });
}

/**
 * The address of the identity provider's error screen for a code, in the given locale: the flow's recorded locale, or the request's own when none is recorded. `error` is not a declared route param, so the builder puts it on the search side.
 */
function errorScreen(error: OidcError, locale: string | undefined): string {
  return buildRoute({ route: 'ContestantAppIdentityProviderError', locale, error });
}

/**
 * Register the identified user through `identity-callback`, or for a sign-in find the account the identity already has, and sign them in on this request's client.
 *
 * A sign-in reads no settings and decides no type. Once `verifyOtp` has set the session, the logout count the request carries is withdrawn, through `cookies`, `request` and `url`, before the arrival marker is set. A failure before that point leaves the count in place.
 *
 * Never throws: every failure is answered with the error screen's address for one closed code. The log names that code and a fixed cause for the operator: the stage that failed, or the cause `invokeIdentityCallback` gives. No value of the tokens and no message the function or the auth service sent is logged.
 * @returns The address the browser is sent to: the Contestant App's root on success, the error screen otherwise.
 */
async function signInThroughIdentityCallback({
  idToken,
  signIn,
  requestedType,
  cookies,
  request,
  url,
  fetch,
  locals,
  projectId,
  locale
}: {
  idToken: string;
  signIn: boolean;
  requestedType: string | undefined;
  cookies: Cookies;
  request: Request;
  url: URL;
  fetch: typeof globalThis.fetch;
  locals: App.Locals;
  projectId: string;
  locale: string | undefined;
}): Promise<string> {
  function failed(error: OidcError, cause: string): string {
    log.error(`[oidc/callback] Registration through identity-callback failed: ${error} (${cause})`);
    return errorScreen(error, locale);
  }

  // Building the provider checks the request's project, and refuses a malformed one.
  let dataProvider: ReturnType<typeof createDataProvider>;
  try {
    dataProvider = createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }), projectId });
  } catch {
    return failed(OIDC_ERROR.configurationError, 'project id unset or malformed');
  }
  const serverSecret = constants.IDENTITY_CALLBACK_SERVER_SECRET;
  if (!serverSecret) return failed(OIDC_ERROR.configurationError, SECRET_UNSET_CAUSE);

  let asked: IdentityCallbackIntent;
  if (signIn) {
    asked = { intent: SIGN_IN_INTENT };
  } else {
    let settings: ContestantAppSettingsInput;
    try {
      settings = (await dataProvider.getAppSettings()) as ContestantAppSettingsInput;
    } catch {
      return failed(OIDC_ERROR.registrationFailed, 'app settings read failed');
    }
    const entityType = identityProviderEntityType(settings, requestedType);
    if (!entityType) return failed(OIDC_ERROR.modeNotAllowed, 'entity type not allowed');
    asked = { entityType };
  }

  const outcome = await invokeIdentityCallback({
    supabase: locals.supabase,
    serverSecret,
    idToken,
    projectId: dataProvider.projectId,
    ...asked
  });
  if (!outcome.ok) return failed(outcome.error, outcome.cause);

  try {
    const { data, error } = await locals.supabase.auth.verifyOtp({ token_hash: outcome.token, type: 'magiclink' });
    if (error) return failed(OIDC_ERROR.registrationFailed, 'the sign-in token was not verified');
    if (!data.session) return failed(OIDC_ERROR.registrationFailed, 'the verified sign-in token gave no session');
  } catch (e) {
    return failed(OIDC_ERROR.registrationFailed, `the sign-in token's verification threw ${errorName(e)}`);
  }

  withdrawLogoutDeadline({ cookies, request, url });
  if (outcome.arrival) cookies.set(COOKIE.identityProviderArrival, outcome.arrival, OIDC_FLOW_COOKIE_OPTIONS);
  return buildRoute({ route: 'ContestantAppHome', locale });
}
