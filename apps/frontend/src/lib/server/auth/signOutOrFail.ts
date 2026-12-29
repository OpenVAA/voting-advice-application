import { log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { createSessionWriter } from '#lib/api/sessionWriter.ts';
import { t } from '#lib/i18n/index.ts';

/**
 * Sign the request's session out of this browser, or end the request on the error page when a session may be left.
 *
 * The user's sessions on other devices are kept. A sign-out that fails, by answering `{ error }` or by rejecting, is logged with the label, and the session writer is then asked whether a session is left. When the call to the auth service is what failed, the auth client has removed the session before answering, and the removal of the cookies is written to this request's response, so no session is found and this returns as after a sign-out that worked. When a session is found or cannot be read, it throws a 503: a caller that redirects to the login page would send a live session there, where the gate sends it straight back.
 *
 * Tested in `signOutOrFail.test.ts`.
 * @param locals - The request's locals, whose client holds the session to end.
 * @param logLabel - The prefix of the logged failure, naming the caller.
 * @returns Once no session is left.
 * @throws SvelteKit's 503 with the text of `error.default` when a session may be left.
 */
export async function signOutOrFail(locals: App.Locals, logLabel: string): Promise<void> {
  const sessionWriter = createSessionWriter({ locals });
  const failure = await sessionWriter.signOut().then(
    (answer) => answer.error,
    (e: Error | undefined) => e ?? new Error('-')
  );
  if (!failure) return;
  log.error(`${logLabel}: signing out failed: ${failure.message ?? '-'}`);
  if (!(await sessionWriter.isSignedOut())) error(503, t('error.default'));
}
