import { fail, redirect } from '@sveltejs/kit';
import { createSessionWriter } from '#lib/api/sessionWriter.ts';
import { passwordLogin, readSessionGrants } from '#lib/auth/index.ts';
import { BOT_CHECK_FIELD } from '#lib/botCheck/index.ts';
import { localizeHref, prefixedHref } from '#lib/i18n/routing.ts';
import { buildRoute, safeRedirectTarget } from '#lib/routes/index.ts';
import { invitationClaimOf } from '#lib/server/auth/invitationClaim.ts';
import { withdrawLogoutDeadline } from '#lib/server/auth/logoutDeadline.ts';
import { visitorSignInOf } from '#lib/server/auth/visitorSignIn.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { GrantClaim, GrantShape, PasswordLoginContext } from '#lib/auth/index.ts';
import type { InvitationClaim } from '#lib/server/auth/invitationClaim.ts';

/**
 * Build the `default` form action of an app's password sign-in page: sign a user in with the posted email address and password, and redirect.
 *
 * The action calls the shared password sign-in helper once and does nothing else before that call. The helper signs in, then claims the user's invitations and refreshes the session when a grant was written, and only then reads the session and applies its grant gate to the grants that reach this project, so a grant the claim wrote counts and a grant in another project does not. On a request with no project the helper claims the user's invitations to administer a project, in every project, and applies the gate to the verified session's grants in every project and to those the claim wrote; the named-project handle then admits the caller only to a project their grants reach. The helper is handed this request's own auth surface, which is what puts the session cookies on this action's response; a nested API route's `Set-Cookie` headers do not propagate back to the browser, and the redirect to the app's protected home does not work without them. The claim and the read of the grants run on one data writer built for this request, on the first call that needs it.
 *
 * Once the helper has admitted the session, and before the redirect, the action withdraws every count of the logout modal the request carries, so that no count a closed tab left can end the session it has signed in. A refusal keeps the count: a refused sign-in leaves a session the request already held as it was, and the request hook ends that session at the browser's next request once the count has run out.
 *
 * Every refusal of the helper is answered in one form: a failure with the helper's status, which the failure's data repeats. The page reads the data when it is rendered from a post made before its script had loaded, and shows the same message as for a post its script made.
 *
 * The posted `redirectTo` is supplied by the caller, and it is validated here and nowhere else: the page passes it on unread. A value the validator refuses is treated as absent, and the redirect then leads to the app's home.
 *
 * The redirect keeps the language of the sign-in page. On a request with no project its path names the locale even when it is the deployment's default, because the project it leads into may have another default.
 *
 * Tested in `passwordLoginAction.test.ts`.
 *
 * @param options.allowedGrants - The grant shapes that open the app, or a function that answers them for a request.
 * @param options.home - The app's home, where a sign-in lands without a valid `redirectTo`.
 * @param options.logLabel - Names the entry point in the helper's log lines.
 * @returns The form action.
 */
export function passwordLoginAction({
  allowedGrants,
  home,
  logLabel
}: {
  allowedGrants: ReadonlyArray<GrantShape> | (() => ReadonlyArray<GrantShape>);
  home: 'AdminAppHome' | 'ContestantAppHome';
  logLabel: string;
}) {
  return async function signIn(event: RequestEvent) {
    const { request, locals, fetch } = event;
    const data = await request.formData();
    // Caller-controlled: see `loginRedirectTarget.ts`. Rejected values fall back to the app home.
    const redirectTo = safeRedirectTarget(data.get('redirectTo') as string | null);

    const claim = invitationClaimOf({ fetch, locals });
    const outcome = await passwordLogin({
      context: {
        auth: createSessionWriter({ locals }),
        getSession: locals.safeGetSession,
        ...(locals.projectId === undefined
          ? projectlessAdmission({ locals, claim })
          : {
              claimInvitations: claim.claimInvitations,
              getProjectGrants: () => claim.writer().getProjectGrants()
            })
      },
      email: data.get('email') as string,
      password: data.get('password') as string,
      visitor: visitorSignInOf(event),
      botCheckToken: (data.get(BOT_CHECK_FIELD) as string | null) || undefined,
      allowedGrants: typeof allowedGrants === 'function' ? allowedGrants() : allowedGrants,
      logLabel
    });
    if (!outcome.ok) return fail(outcome.status, { status: outcome.status });
    withdrawLogoutDeadline(event);
    const target = redirectTo && localizedAppPath(redirectTo, locals);
    if (target) return redirect(303, target);
    return redirect(303, landingHref(buildRoute({ route: home, locale: locals.currentLocale }), locals));
  };
}

/** A path rooted at a single `/`: neither a protocol-relative `//host` nor a `/\host`, which browsers read as one. */
const ROOTED_PATH = /^\/(?![/\\])/;

/**
 * A path of the app in the request's locale. On a request with no project the locale is always named: the page the path leads to belongs to a project whose default locale may be another one.
 * @param href - The path.
 * @param locals - The request's locals.
 * @returns The path in the request's locale.
 */
function landingHref(href: string, { currentLocale: locale, projectId }: App.Locals): string {
  return projectId === undefined ? prefixedHref(href, locale) : localizeHref(href, { locale });
}

/**
 * A validated `redirectTo` as a same-origin path in the request's locale. It is a relative path with no route name, so it is localized directly rather than built by `buildRoute`.
 *
 * `localizeHref` returns an href that is not a path unchanged, so containment is checked here on both the rooted input and the localized output, whatever the validator admits.
 * @param redirectTo - The validated value.
 * @param locals - The request's locals.
 * @returns The path, or `undefined` when it would not stay a same-origin path.
 */
function localizedAppPath(redirectTo: string, locals: App.Locals): string | undefined {
  const href = `/${redirectTo}`;
  if (!ROOTED_PATH.test(href)) return undefined;
  const target = landingHref(href, locals);
  return ROOTED_PATH.test(target) ? target : undefined;
}

/**
 * The claim and the grant read of a sign-in on a request with no project (the central host before a project is named): the user's invitations to administer a project are claimed, in every project, and admission is decided from the verified session's grant claim and the grants the claim answered with, which reads no project data. The claimed grants are counted beside the token's, so a session whose refresh failed is not refused here; the Admin App's own load reads the token, and admits such a user from the next sign-in on.
 * @param options.locals - The request's locals.
 * @param options.claim - The request's invitation claim.
 * @returns The two members of the admission context.
 */
function projectlessAdmission({
  locals,
  claim
}: {
  locals: App.Locals;
  claim: InvitationClaim;
}): Pick<PasswordLoginContext, 'claimInvitations' | 'getProjectGrants'> {
  let claimed: Array<GrantClaim> = [];
  return {
    claimInvitations: async () => {
      const result = await claim.claimInvitations();
      claimed = result.claimed;
      return result;
    },
    getProjectGrants: async () => {
      const { session } = await locals.safeGetSession();
      return session ? [...readSessionGrants(session), ...claimed] : [];
    }
  };
}
