import { OIDC_ERROR, oidcErrorFromFunction } from '#contestant/utils/oidcError.ts';
import type { OidcError } from '#contestant/utils/oidcError.ts';
import type { IdentityAnswer, IdentityIntent, ServerCall, SessionWriter } from '#lib/api/base/sessionWriter.type.ts';
import type { IdentityProviderArrival } from '#lib/contestant/gates/gates.ts';

/**
 * The outcome of {@link invokeIdentityCallback}: the arrival marker, `null` for a sign-in, and the sign-in token, or one closed code with a fixed cause for the operator's log.
 */
export type IdentityCallbackOutcome =
  { ok: true; arrival: IdentityProviderArrival; token: string } | { ok: false; error: OidcError; cause: string };

/** The marker each successful `result` of a registration leaves. */
const ARRIVAL_OF_REGISTRATION: Readonly<Record<string, IdentityProviderArrival>> = Object.freeze({
  created: 'created',
  found: 'existing',
  no_entity: 'existing'
});

/** The marker the one successful `result` of a sign-in leaves: none, because the user came to sign in and not to register. */
const ARRIVAL_OF_SIGN_IN: Readonly<Record<string, IdentityProviderArrival>> = Object.freeze({
  signed_in: null
});

/**
 * Ask the backend's `identity-callback` for a registration or a sign-in with a verified id_token, and read its answer.
 *
 * Each intent accepts only its own successes: `created`, `found` and `no_entity` for a registration, `signed_in` for a sign-in.
 *
 * Never throws. A failed answer, and a success of the other intent, is mapped to a code by `oidcErrorFromFunction`, and a successful one without a sign-in token is `registration_failed`. The cause names the stage that failed, or the function's closed `result` and its HTTP status, or the name of the error the invoke threw; it holds no value of the tokens and no message the function sent.
 * @param sessionWriter - The request's session writer, which makes the call.
 * @param serverCredential - What the function accepts as its credential: the frontend server's `IDENTITY_CALLBACK_SERVER_SECRET`.
 * @param idToken - The provider's id_token, already verified.
 * @param projectId - The project the application is scoped to.
 * @param intent - `sign_in` for a sign-in; absent or `register` for a registration.
 * @param entityType - For a registration, the entity type the registration matrix allowed.
 */
export async function invokeIdentityCallback({
  sessionWriter,
  ...asked
}: {
  sessionWriter: Pick<SessionWriter, 'resolveIdentity'>;
} & ServerCall & { idToken: string } & IdentityIntent): Promise<IdentityCallbackOutcome> {
  const signIn = asked.intent === 'sign_in';
  let answer: IdentityAnswer;
  try {
    answer = await sessionWriter.resolveIdentity(asked);
  } catch (e) {
    return { ok: false, error: oidcErrorFromFunction(undefined), cause: `the invoke threw ${errorName(e)}` };
  }

  const { result, token } = answer;
  const arrivals = signIn ? ARRIVAL_OF_SIGN_IN : ARRIVAL_OF_REGISTRATION;
  const succeeded = typeof result === 'string' && Object.hasOwn(arrivals, result);
  const answerCause = `function result ${String(result)}, status ${answer.status}`;
  if (!succeeded)
    return { ok: false, error: oidcErrorFromFunction(result), cause: withAnswerHint(answerCause, result) };
  if (typeof token !== 'string' || token === '')
    return { ok: false, error: OIDC_ERROR.registrationFailed, cause: `${answerCause}, with no sign-in token` };
  return { ok: true, arrival: arrivals[result as string], token };
}

/** The name of a thrown value, the only part of it a log names: never its message. */
export function errorName(thrown: unknown): string {
  return thrown instanceof Error ? thrown.name : 'a non-error value';
}

/**
 * Add the operator hint a function `result` has to the log's cause. `refused` is the function's answer to a missing or mismatched credential, which the function does not log itself.
 */
function withAnswerHint(cause: string, result: unknown): string {
  return result === 'refused' ? `${cause}; the secret differs between the root .env and the function env` : cause;
}
