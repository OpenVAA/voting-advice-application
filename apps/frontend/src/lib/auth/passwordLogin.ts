import { log } from '@openvaa/app-shared';
import { logSecurityEvent } from './securityEvent';
import { admitSession } from './sessionAdmission';
import type { SessionWriter, VisitorSignIn } from '#lib/api/base/sessionWriter.type.ts';
import type { GrantShape } from './roles';
import type { SessionAdmissionContext, SessionAdmissionOutcome } from './sessionAdmission';

/**
 * Sign a principal in with a password and gate them on a set of grant shapes.
 *
 * After a successful sign-in the session is handed to `admitSession`, which claims the user's invitations, refreshes the session when a grant was written, and only then reads the session and applies the gate. Wrong credentials never reach the claim.
 *
 * ## Why the caller's request context is required rather than optional
 *
 * The sign-in must be issued on the CALLER'S OWN client, so the session cookies land on the response the caller is building. Creating a client inside this helper would put them on a nested response instead, whose `Set-Cookie` headers never reach the browser — a recorded incident, and the reason both login form actions carry a docblock warning about it. There is deliberately no arm of this function that works without a context.
 *
 * ## Why it returns an outcome instead of throwing or redirecting
 *
 * The surviving entry points have genuinely different error and redirect semantics, and a helper that redirected would force one of them to be emulated by the other. Each caller translates the outcome into its own failure response and its own redirect target; the grant-shape set, the redirect target and the log label are the only things that differ between them.
 *
 * ## What it deliberately does not take
 *
 * A scope, role or permission parameter supplied by the request. The allowed set is chosen by the entry point, in code. On a login path the caller is unauthenticated by definition, so a grant shape read out of request input would be attacker-controlled input deciding its own gate.
 *
 * Holds no module-level mutable state: two concurrent invocations carrying different contexts cannot observe each other.
 * @param options.context - This request's own auth surface. Required; see above.
 * @param options.email - The submitted e-mail.
 * @param options.password - The submitted password. Never logged.
 * @param options.visitor - What lets the backend count the attempt against the visitor's network address; without it the attempt is counted against this server's.
 * @param options.botCheckToken - The visitor's token of the bot check, when the deployment has the check on.
 * @param options.allowedGrants - The `(scope, role)` grant shapes that open this entry point. No default, deliberately.
 * @param options.logLabel - Names the entry point in this helper's log lines, which is what preserves the callers' distinct messages without a role switch.
 * @returns A discriminated outcome. Never throws for an expected failure.
 */
export async function passwordLogin({
  context,
  email,
  password,
  visitor,
  botCheckToken,
  allowedGrants,
  logLabel
}: {
  context: PasswordLoginContext;
  email: string;
  password: string;
  visitor?: VisitorSignIn;
  botCheckToken?: string;
  allowedGrants: ReadonlyArray<GrantShape>;
  logLabel: string;
}): Promise<PasswordLoginOutcome> {
  const { error: signInError } = await context.auth.signInWithPassword({ email, password, visitor, botCheckToken });
  if (signInError) {
    log.error(`${logLabel} failed: ${signInError.message}`);
    if (signInError.status === 429) {
      logSecurityEvent('sign-in-throttled', logLabel);
      return { ok: false, status: 429, reason: 'rateLimited' };
    }
    if (signInError.reason === 'botCheckFailed') return { ok: false, status: 422, reason: 'botCheckFailed' };
    if (signInError.reason === 'botCheckUnavailable') return { ok: false, status: 503, reason: 'botCheckUnavailable' };
    logSecurityEvent('sign-in-failed', logLabel);
    return { ok: false, status: 400, reason: 'invalidCredentials' };
  }

  return admitSession({ context, allowedGrants, logLabel });
}

/**
 * The slice of the caller's request context this helper acts through: what an admission needs, and the sign-in.
 */
export type PasswordLoginContext = SessionAdmissionContext & {
  auth: Pick<SessionWriter, 'signInWithPassword'>;
};

/**
 * What a login attempt came to: refused credentials, a sign-in the bot check refused or could not check, a sign-in refused at the backend's rate limit, or what the admission of the session came to.
 *
 * Statuses are the ones the callers return for these cases, so translating an outcome into a form-action failure stays a one-liner. `reason` is for the caller and the logs; it is never surfaced to the browser as a message, because the failures are deliberately indistinguishable to an unauthenticated caller beyond their status. A rate-limit refusal keeps its own status 429 so the page can say to wait rather than that the credentials are wrong.
 */
export type PasswordLoginOutcome =
  | SessionAdmissionOutcome
  | { ok: false; status: 400; reason: 'invalidCredentials' }
  | { ok: false; status: 422; reason: 'botCheckFailed' }
  | { ok: false; status: 429; reason: 'rateLimited' }
  | { ok: false; status: 503; reason: 'botCheckUnavailable' };
