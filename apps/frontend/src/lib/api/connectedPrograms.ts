import { log } from '@openvaa/app-shared';
import {
  readAllowedPrograms,
  removeAllowedProgram,
  storeAllowedProgram
} from './adapters/supabase/utils/allowedPrograms';
import { listCallerProjects } from './adminWriter';
import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from './adapters/supabase/supabaseAdapter.type';

/**
 * The programs a user allows to act for them, over Supabase Auth's OAuth server: a program's request to be allowed, the user's answer to it, and the programs allowed so far. What a program can reach is the database's to hold: a program Auth lets in reaches nothing until `allow_program` has stored the projects the user chose. Every call runs as the request's signed-in user.
 */

/** The request's `locals`, whose client holds the user's session. */
type Locals = { supabase: SupabaseClient<SupabaseDatabase> };

/** A program that a user allows or is asked to allow. */
export type ConnectedProgram = {
  id: string;
  /** The name the program registered with; whoever made it chose it. */
  name: string;
};

/** A project a program may be let into. */
export type ProgramProject = { id: string; name: string };

/** What the user lets a program do: in which projects, and whether it may change content there or only read it. */
export type ProgramAccess = { projects: Array<ProgramProject>; canChange: boolean };

/** A program allowed so far. `access` is `null` for one with no stored choice, which reaches nothing. */
export type AllowedProgram = ConnectedProgram & { access: ProgramAccess | null };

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
  if (SCRIPT_SCHEMES.has(protocol)) return scriptAddress();
  return {
    type: 'request',
    authorizationId,
    program: { id: data.client.id, name: data.client.name },
    returnsTo: host && /^https?:$/.test(protocol) ? host : protocol
  };
}

/**
 * The projects the user can let a program into: those whose content the user may read.
 * @param locals - The request's `locals`.
 * @returns The projects by name, or `undefined` when they could not be read.
 */
export async function listProgramProjects(locals: Locals): Promise<Array<ProgramProject> | undefined> {
  const outcome = await listCallerProjects({ locals });
  if (outcome.type !== 'success') return undefined;
  return outcome.projects
    .filter(({ permissions }) => permissions.includes('project.read_entities'))
    .map(({ project_id: id, name }) => ({ id, name }));
}

/**
 * Let a program act for the user in the chosen projects: store the choice, and then answer the program's request. When the answer cannot be given, the choice is removed again.
 * @param locals - The request's `locals`.
 * @param request - The program's request, as {@link readProgramRequest} read it.
 * @param access - The ids of the chosen projects, and whether the program may change their content.
 * @returns What came of it; `redirectUrl` takes the answer to the program.
 */
export async function allowProgram(
  locals: Locals,
  { authorizationId, program }: Extract<ProgramRequest, { type: 'request' }>,
  { projectIds, canChange }: { projectIds: Array<string>; canChange: boolean }
): Promise<ProgramAnswer> {
  const stored = await storeAllowedProgram(locals.supabase, { programId: program.id, projectIds, canChange });
  if (!stored) return { type: 'failed' };
  const { data, error } = await locals.supabase.auth.oauth.approveAuthorization(authorizationId, ANSWER_OPTIONS);
  if (!error && data) return { type: 'answered', redirectUrl: data.redirect_url };
  await removeAllowedProgram(locals.supabase, program.id);
  return unansweredOutcome(error, 'A program could not be allowed.');
}

/**
 * Refuse a program's request.
 * @param locals - The request's `locals`.
 * @param authorizationId - The request's id.
 * @returns What came of it; `redirectUrl` takes the answer to the program.
 */
export async function denyProgram(locals: Locals, authorizationId: string): Promise<ProgramAnswer> {
  const { data, error } = await locals.supabase.auth.oauth.denyAuthorization(authorizationId, ANSWER_OPTIONS);
  if (error || !data) return unansweredOutcome(error, 'A program could not be refused.');
  if (SCRIPT_SCHEMES.has(new URL(data.redirect_url).protocol)) return scriptAddress();
  return { type: 'answered', redirectUrl: data.redirect_url };
}

/** The schemes of addresses a browser runs or shows as this site's own content. The page goes to the address an answer is sent to, which the program chose. */
const SCRIPT_SCHEMES: ReadonlySet<string> = new Set(['javascript:', 'data:', 'vbscript:', 'blob:']);

function scriptAddress(): { type: 'failed' } {
  log.warn('A program asked for its answer at an address that is a script.');
  return { type: 'failed' };
}

/** The caller sends the user back to the program, not Auth's client. */
const ANSWER_OPTIONS = { skipBrowserRedirect: true };

/** Tell a request Auth does not know, or no longer takes, from a call that failed, which is logged. */
function unansweredOutcome(error: AuthError | null, message: string): { type: 'gone' } | { type: 'failed' } {
  if (error?.status === 400 || error?.status === 404) return { type: 'gone' };
  log.error(message, { err: error });
  return { type: 'failed' };
}

/**
 * The programs the user allows to act for them, each with what it may do.
 * @param locals - The request's `locals`.
 * @returns The programs, or `undefined` when they could not be read.
 */
export async function listConnectedPrograms(locals: Locals): Promise<Array<AllowedProgram> | undefined> {
  const [grants, stored] = await Promise.all([
    locals.supabase.auth.oauth.listGrants(),
    readAllowedPrograms(locals.supabase)
  ]);
  if (stored.type !== 'success') return undefined;
  if (grants.error || !grants.data) {
    log.error('The connected programs could not be read.', { err: grants.error });
    return undefined;
  }
  return grants.data.map(({ client }) => {
    const choice = stored.programs.find(({ client_id: id }) => id === client.id);
    const access = choice ? { projects: choice.projects, canChange: choice.can_change } : null;
    return { id: client.id, name: client.name, access };
  });
}

/**
 * Stop allowing a program. Its access ends first, with its next request, and then its sessions.
 * @param locals - The request's `locals`.
 * @param programId - The program.
 * @returns Whether both were done.
 */
export async function removeConnectedProgram(locals: Locals, programId: string): Promise<boolean> {
  if (!(await removeAllowedProgram(locals.supabase, programId))) return false;
  const { error } = await locals.supabase.auth.oauth.revokeGrant({ clientId: programId });
  if (error) log.error('A connected program could not be removed.', { err: error });
  return !error;
}
