/**
 * The two database reads of the named-project handle, each through the request's own verified client.
 */

import { log } from '@openvaa/app-shared';
import { listCallerProjects } from '#lib/api/adminWriter.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import type { UserProject } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type { GrantClaim } from '#lib/auth/index.ts';

/**
 * The signed-in caller's grants that reach a project, read with `get_user_project_grants` for that project.
 * @param event - The request.
 * @param projectId - The named project, normalised.
 * @returns The grants, or `undefined` when the read failed.
 */
export async function readNamedProjectGrants(
  event: RequestEvent,
  projectId: string
): Promise<ReadonlyArray<GrantClaim> | undefined> {
  try {
    return await createDataWriter({ fetch: event.fetch, locals: { ...event.locals, projectId } }).getProjectGrants();
  } catch (e) {
    log.error('The grants on the named project could not be read.', { projectId, err: e });
    return undefined;
  }
}

/**
 * The projects the signed-in caller reaches.
 * @param event - The request.
 * @returns The projects, or `undefined` when the read failed.
 */
export async function listNamedProjectCallerProjects(
  event: RequestEvent
): Promise<ReadonlyArray<UserProject> | undefined> {
  const outcome = await listCallerProjects({ fetch: event.fetch, locals: event.locals });
  return outcome.type === 'success' ? outcome.projects : undefined;
}
