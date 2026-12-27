import { error, redirect } from '@sveltejs/kit';
import { listConnectedPrograms, listProgramProjects, readProgramRequest } from '#lib/api/connectedPrograms.ts';
import { readSessionGrants } from '#lib/auth/index.ts';
import { AuthorizationIdSchema } from '#lib/commands/admin/programs.ts';
import { t } from '#lib/i18n/index.ts';
import { programsSwitchedOn } from '#lib/server/admin/programsSwitchedOn.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { ProgramProject, ProgramRequest } from '#lib/api/connectedPrograms.ts';

/**
 * # The programs that may act for an administrator
 *
 * With `authorization_id` in the address, as Supabase Auth's OAuth server opens it, the page asks whether the program that made the request may act for the signed-in user, in which projects, and whether it may change their content. Without it, the page lists the programs the user has allowed. Both concern the user, and not the open project.
 *
 * A user whose access is to the whole deployment can allow no program, since such a user's projects are everyone's. The database refuses it too.
 *
 * The page answers 404 unless `CONNECTED_PROGRAMS` is `true`. The protected layout decides who sees it, and Auth is asked nothing for a user it does not admit or who must pass a gate first.
 */

export async function load({ locals, parent, setHeaders, url }) {
  // First, so that a refusal or a redirect of this load or of a layout's carries them too.
  forbidFraming({ setHeaders });
  requireSwitchedOn();
  const layout = await parent();
  if (!layout.admitted || layout.gate) return NOTHING;

  const authorizationId = authorizationIdOf(url);
  if (authorizationId === undefined) return { ...NOTHING, programs: (await listConnectedPrograms(locals)) ?? null };
  const request: ProgramRequest = authorizationId
    ? await readProgramRequest(locals, authorizationId)
    : { type: 'gone' };
  if (request.type === 'answered') redirect(303, request.redirectUrl, { external: true });
  if (request.type !== 'request') return { ...NOTHING, request };

  const { session } = await locals.safeGetSession();
  if (session && readSessionGrants(session).some(({ scope }) => scope === 'global'))
    return { ...NOTHING, request, choice: { type: 'tooWide' as const } };
  const projects = await listProgramProjects(locals);
  if (!projects) return { ...NOTHING, request: { type: 'failed' as const } };
  return { ...NOTHING, request, choice: { type: 'projects' as const, projects } };
}

/** What the page shows a user it has nothing for. */
const NOTHING: {
  request: ProgramRequest | null;
  /** What the user can choose for the program of a `request`: some of the `projects`, or nothing for a user whose access is `tooWide`. */
  choice: { type: 'projects'; projects: Array<ProgramProject> } | { type: 'tooWide' } | null;
  programs: Awaited<ReturnType<typeof listConnectedPrograms>> | null;
} = { request: null, choice: null, programs: null };

/**
 * The id of the program's request the address names.
 * @returns The id, `null` when the address holds something else in its place, or `undefined` when it names no request.
 */
function authorizationIdOf(url: URL): string | null | undefined {
  const id = url.searchParams.get('authorization_id');
  if (!id) return undefined;
  return AuthorizationIdSchema.safeParse(id).data ?? null;
}

function requireSwitchedOn(): void {
  if (!programsSwitchedOn()) error(404, t('error.404'));
}

/** Keep the page out of other sites' frames, since it asks for consent. A response takes these headers once. */
function forbidFraming({ setHeaders }: Pick<RequestEvent, 'setHeaders'>): void {
  setHeaders({ 'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'DENY' });
}
