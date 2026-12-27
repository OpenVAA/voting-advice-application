import { log } from '@openvaa/app-shared';
import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from './adapters/supabase/supabaseAdapter.type';

/**
 * The programs a user allows to act for them, over Supabase Auth's OAuth server: a program's request to be allowed, the user's answer to it, and the programs allowed so far. Every call runs as the request's signed-in user.
 */

/** The request's `locals`, whose client holds the user's session. */
type Locals = { supabase: SupabaseClient<SupabaseDatabase> };

/** A program that a user allows or is asked to allow. */
export type ConnectedProgram = {
  id: string;
  /** The name the program registered with; whoever made it chose it. */
  name: string;
};

/**
 * What a program's request comes to.
 * - `request`: the user is to answer it. `returnsTo` says where the answer is sent: the host of a web address, or the scheme of any other, whose host names no site.
 * - `answered`: the user allowed the program earlier, and `redirectUrl` leads back to it.
 * - `gone`: there is no such request, or it is too old.
 * - `failed`: Auth could not say.
 */
export type ProgramRequest =
  | { type: 'request'; authorizationId: string; program: ConnectedProgram; returnsTo: string }
  | { type: 'answered'; redirectUrl: string }
  | { type: 'gone' }
  | { type: 'failed' };

/** What the user's answer to a program's request comes to: `answered` once Auth has taken it, and `failed` when it could not. */
export type ProgramAnswer = Exclude<ProgramRequest, { type: 'request' }>;

/**
 * Read a program's request.
 * @param locals - The request's `locals`.
 * @param authorizationId - The request's id, from the address bar.
 */
export async function readProgramRequest(locals: Locals, authorizationId: string): Promise<ProgramRequest> {
  const { data, error } = await locals.supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !data) return unansweredOutcome(error, 'A program’s request could not be read.');
  if (!('client' in data)) return { type: 'answered', redirectUrl: data.redirect_url };
  const { protocol, host } = new URL(data.redirect_uri);
  return {
    type: 'request',
    authorizationId,
    program: { id: data.client.id, name: data.client.name },
    returnsTo: host && /^https?:$/.test(protocol) ? host : protocol
  };
}

/**
 * Give the user's answer to a program's request.
 * @param locals - The request's `locals`.
 * @param authorizationId - The request's id.
 * @param allow - Whether the program may act for the user.
 * @returns What came of it; `redirectUrl` takes the answer to the program.
 */
export async function answerProgramRequest(
  locals: Locals,
  authorizationId: string,
  allow: boolean
): Promise<ProgramAnswer> {
  const { oauth } = locals.supabase.auth;
  const options = { skipBrowserRedirect: true };
  const { data, error } = allow
    ? await oauth.approveAuthorization(authorizationId, options)
    : await oauth.denyAuthorization(authorizationId, options);
  if (error || !data) return unansweredOutcome(error, 'The answer to a program’s request could not be given.');
  return { type: 'answered', redirectUrl: data.redirect_url };
}

/** Tell a request Auth does not know, or no longer takes, from a call that failed, which is logged. */
function unansweredOutcome(error: AuthError | null, message: string): { type: 'gone' } | { type: 'failed' } {
  if (error?.status === 400 || error?.status === 404) return { type: 'gone' };
  log.error(message, { err: error });
  return { type: 'failed' };
}

/**
 * The programs the user allows to act for them.
 * @param locals - The request's `locals`.
 * @returns The programs, or `undefined` when they could not be read.
 */
export async function listConnectedPrograms(locals: Locals): Promise<Array<ConnectedProgram> | undefined> {
  const { data, error } = await locals.supabase.auth.oauth.listGrants();
  if (!error && data) return data.map(({ client }) => ({ id: client.id, name: client.name }));
  log.error('The connected programs could not be read.', { err: error });
  return undefined;
}

/**
 * Stop allowing a program: its sessions end with it.
 * @param locals - The request's `locals`.
 * @param programId - The program.
 * @returns Whether it was done.
 */
export async function removeConnectedProgram(locals: Locals, programId: string): Promise<boolean> {
  const { error } = await locals.supabase.auth.oauth.revokeGrant({ clientId: programId });
  if (error) log.error('A connected program could not be removed.', { err: error });
  return !error;
}
