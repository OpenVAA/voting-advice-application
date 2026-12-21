/**
 * Server-side OIDC authorization endpoint: starts the identity provider's flow for the entity type the user registers as, or to sign in to the account the identity already has.
 *
 * The body is `{ intent?: 'sign_in', entityType?: string }`; every other key is ignored. An `intent` that is present with any other value than `sign_in` answers 400.
 *
 * A sign-in skips steps 1 and 2 and names no type: it creates nothing, so neither the registration modes nor the answers lock refuse it, and `identity-callback` signs in only an account the identity already has. In step 5 it sets the intent cookie to `sign_in` and removes any type cookie; a registration removes any intent cookie.
 *
 * A request that names no project answers 404 before anything else.
 *
 * 1. The request's project's application settings are read anonymously at request time. A read that fails answers 503 `{ error: 'unavailable' }`.
 * 2. The type is checked against the registration matrix before anyone is sent to the provider, through `identityProviderEntityType` over `identityProviderEntityTypes`, the function the registration screen reads the types it offers from. A named type must be in that list; an absent one is taken only when the list holds exactly one. Anything else, and every type while answers are locked, answers 403 `{ error: 'mode_not_allowed' }`.
 * 3. The `state` is signed with `IDENTITY_CALLBACK_SERVER_SECRET` for this request's origin and project (`signOidcState`), so the callback can check the flow belongs to its own host and project. The redirect the provider is given is `oidcRedirectUri`: in `single` mode this endpoint's own origin and the callback's path, in `host` mode the central host's callback, which sends the browser back to the origin the state names. Idura's signed request (JAR) is built here too, so its signing keys never reach the browser. An unset secret or an unusable project-resolution configuration answers 500 and sets no cookie.
 * 4. The provider is asked to show its screens in the request's locale, `locals.currentLocale`, as `ui_locales`. The registration screen posts under its own locale's prefix, so that locale is the one the page was shown in.
 * 5. The signed `state`, the provider's `nonce` when it returns one (Idura), the chosen type and the request's locale are set as httpOnly cookies with the flow's attributes, `OIDC_FLOW_COOKIE_OPTIONS`, and the answer is `{ authorizeUrl }`. The callback lands the user in the locale this cookie names.
 *
 * The type and intent cookies return with the provider's redirect and are bound to the flow only by the cookie jar and its lifetime. They select what the callback asks for and never authorise: every reader of the type checks the matrix again, a sign-in creates nothing, and the `identity-callback` function's checks are the authority.
 */

import { log } from '@openvaa/app-shared';
import { error, isHttpError, json } from '@sveltejs/kit';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import { getActiveProvider } from '#lib/api/utils/auth/providers/index.ts';
import { identityProviderEntityType } from '#lib/contestant/utils/registrationOffer.ts';
import { COOKIE, OIDC_FLOW_COOKIE_OPTIONS } from '#lib/cookies/index.ts';
import { oidcRedirectUri } from '#lib/server/auth/oidcRedirectUri.ts';
import { signOidcState } from '#lib/server/auth/oidcState.ts';
import { constants } from '#lib/server/constants.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import type { ContestantAppSettingsInput } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';

/** The one `intent` the body may name: a sign-in to the account the identity already has. */
const SIGN_IN_INTENT = 'sign_in';

export async function POST({ cookies, fetch, locals, request, url }: RequestEvent): Promise<Response> {
  const { projectId } = locals;
  if (projectId === undefined) error(404);
  try {
    const body: unknown = await request.json().catch(() => error(400, 'The body must be JSON'));
    const fields: Record<string, unknown> = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (fields.intent !== undefined && fields.intent !== SIGN_IN_INTENT)
      error(400, `The intent must be absent or '${SIGN_IN_INTENT}'`);
    const signIn = fields.intent === SIGN_IN_INTENT;

    let entityType: string | undefined;
    if (!signIn) {
      const dataProvider = createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }), projectId });
      let settings: ContestantAppSettingsInput;
      try {
        settings = (await dataProvider.getAppSettings()) as ContestantAppSettingsInput;
      } catch (e) {
        log.error(
          `[oidc/authorize] Error reading app settings: ${(e as Error | undefined)?.message ?? 'No error message'}`,
          { err: e }
        );
        return json({ error: 'unavailable' }, { status: 503 });
      }

      entityType = identityProviderEntityType(settings, fields.entityType);
      if (!entityType) return json({ error: 'mode_not_allowed' }, { status: 403 });
    }

    const resolution = projectResolution();
    if (resolution.mode === 'unusable') throw new Error(resolution.message);
    const state = await signOidcState(constants.IDENTITY_CALLBACK_SERVER_SECRET, { origin: url.origin, projectId });
    const redirectUri = oidcRedirectUri({ resolution, url });

    const provider = getActiveProvider();
    const result = await provider.getAuthorizeUrl({ redirectUri, state, locale: locals.currentLocale });

    cookies.set(COOKIE.oidcState, result.state, OIDC_FLOW_COOKIE_OPTIONS);
    if (result.nonce) cookies.set(COOKIE.oidcNonce, result.nonce, OIDC_FLOW_COOKIE_OPTIONS);
    if (entityType) {
      cookies.set(COOKIE.oidcEntityType, entityType, OIDC_FLOW_COOKIE_OPTIONS);
      cookies.delete(COOKIE.oidcIntent, { path: '/' });
    } else {
      cookies.set(COOKIE.oidcIntent, SIGN_IN_INTENT, OIDC_FLOW_COOKIE_OPTIONS);
      cookies.delete(COOKIE.oidcEntityType, { path: '/' });
    }
    cookies.set(COOKIE.oidcLocale, locals.currentLocale, OIDC_FLOW_COOKIE_OPTIONS);

    return json({ authorizeUrl: result.authorizeUrl });
  } catch (e) {
    // The endpoint's own 4xx contract must survive its own catch: `error()` THROWS, so an in-`try` `error(400, ...)` would otherwise be swallowed and re-reported as a 500. Do not simplify this back into the `log.error` below.
    if (isHttpError(e)) throw e;
    log.error('Failed to construct authorization request', { err: e });
    return error(500, 'Failed to construct authorization request');
  }
}
