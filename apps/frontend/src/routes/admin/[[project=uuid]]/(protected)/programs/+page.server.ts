import { error, fail, redirect } from '@sveltejs/kit';
import {
  allowProgram,
  denyProgram,
  listConnectedPrograms,
  listProgramProjects,
  readProgramRequest,
  removeConnectedProgram
} from '#lib/api/connectedPrograms.ts';
import { ADMIN_GRANTS, hasAnyGrant, readSessionGrants } from '#lib/auth/index.ts';
import { t } from '#lib/i18n/index.ts';
import { isSwitchedOn } from '#lib/server/envSwitch.ts';
import { env } from '#lib/server/privateEnv.ts';
import type { RequestEvent } from '@sveltejs/kit';
import type { ProgramAnswer, ProgramProject, ProgramRequest } from '#lib/api/connectedPrograms.ts';

/**
 * # The programs that may act for an administrator
 *
 * With `authorization_id` in the address, as Supabase Auth's OAuth server opens it, the page asks whether the program that made the request may act for the signed-in user, in which projects, and whether it may change their content. Without it, the page lists the programs the user has allowed. Both concern the user, and not the open project.
 *
 * A user whose access is to the whole deployment can allow no program, since such a user's projects are everyone's. The database refuses it too.
 *
 * The page answers 404 unless `CONNECTED_PROGRAMS` is `true`, its actions included. The protected layout decides who sees it, and Auth is asked nothing for a user it does not admit or who must pass a gate first. An action runs without the layout's load, so each checks for an administrator itself.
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

export const actions = {
  allow: (event: RequestEvent) =>
    asAdministrator(event, async () => {
      const authorizationId = authorizationIdOf(event.url);
      if (!authorizationId) return follow({ type: 'gone' });
      const form = await event.request.formData();
      const projectIds = form.getAll('projectId').filter((id) => typeof id === 'string');
      const canChange = form.get('mode') === 'change';
      if (projectIds.length === 0) return fail(400, { noProjects: true, canChange });
      const request = await readProgramRequest(event.locals, authorizationId);
      return follow(
        request.type === 'request' ? await allowProgram(event.locals, request, { projectIds, canChange }) : request
      );
    }),
  deny: (event: RequestEvent) =>
    asAdministrator(event, async () => {
      const authorizationId = authorizationIdOf(event.url);
      return follow(authorizationId ? await denyProgram(event.locals, authorizationId) : { type: 'gone' });
    }),
  remove: (event: RequestEvent) =>
    asAdministrator(event, async () => {
      const id = (await event.request.formData()).get('id');
      if (typeof id !== 'string' || !id) return fail(400, { removed: false });
      return (await removeConnectedProgram(event.locals, id)) ? { removed: true } : fail(500, { removed: false });
    })
};

/** Take the user's answer back to the program, or say what became of it. After a 410 the load finds the request gone, and the page says so. */
function follow(outcome: ProgramAnswer) {
  if (outcome.type === 'gone') return fail(410);
  if (outcome.type === 'failed') return fail(503, { answered: false });
  redirect(303, outcome.redirectUrl, { external: true });
}

/**
 * The id of the program's request the address names. It becomes a segment of the path of a call to Auth, so only the characters of an id are let through.
 * @returns The id, `null` when the address holds something else in its place, or `undefined` when it names no request.
 */
function authorizationIdOf(url: URL): string | null | undefined {
  const id = url.searchParams.get('authorization_id');
  if (!id) return undefined;
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

/** Run an action for a signed-in administrator, and end the request for anyone else. */
async function asAdministrator<TReply>(event: RequestEvent, act: () => Promise<TReply>): Promise<TReply> {
  try {
    await requireAdministrator(event);
    return await act();
  } catch (thrown) {
    // A redirect or an error ends the request without the load, which sets the headers after any other answer.
    forbidFraming(event);
    throw thrown;
  }
}

/** End the request unless the page is switched on and an administrator is signed in. */
async function requireAdministrator({ locals }: Pick<RequestEvent, 'locals'>): Promise<void> {
  requireSwitchedOn();
  const { session } = await locals.safeGetSession();
  if (!session || !hasAnyGrant(readSessionGrants(session), ADMIN_GRANTS)) error(403, t('error.403'));
}

function requireSwitchedOn(): void {
  if (!isSwitchedOn(env.CONNECTED_PROGRAMS)) error(404, t('error.404'));
}

/** Keep the page out of other sites' frames, since it asks for consent. A response takes these headers once. */
function forbidFraming({ setHeaders }: Pick<RequestEvent, 'setHeaders'>): void {
  setHeaders({ 'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'DENY' });
}
