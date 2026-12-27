/**
 * The Deno wiring of the served-project decision: the one reader of `PROJECT_RESOLUTION`, `PUBLIC_PROJECT_ID`, `ADMIN_ORIGIN` and, for the decision, `SITE_URL`, the primary-host lookup through `public.project_primary_host`, and the status lookup of a project with no such host (`hostlessProject`).
 *
 * - PROJECT_RESOLUTION: the mode (optional; unset, empty or `single` is single mode, `host` is host mode, any other value is unusable)
 * - PUBLIC_PROJECT_ID: the one project single mode serves (required in single mode, not read in host mode)
 * - ADMIN_ORIGIN: the origin of the central host the Admin App is served on, where an Admin App link starts in host mode (required in host mode, not read in single mode)
 * - SITE_URL: the browser-facing origin; in single mode every link starts with it, in host mode it gives a project host's origin its scheme and port (required in both modes)
 *
 * The three mode variables are read with plain `Deno.env.get`, so the required-variable guard sees only `SITE_URL`: which of the others is required depends on the mode, and `readProjectResolution` names the one that makes a configuration unusable.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. The mailing functions import it by relative path (`../_shared/servedProjectEnv.ts`). The rule it wires is the pure `servedProject.ts`'s.
 */

import { requireEnv } from './envConfig.ts';
import { readProjectResolution, resolveHostlessProject, resolveServedProject } from './servedProject.ts';
import type { SupabaseClient } from './clients.ts';
import type { ProjectResolution, ServedProjectDecision } from './servedProject.ts';

/**
 * Decide whether the function serves the project a request names, and with which origins.
 *
 * @param projectId - The project the request names, of any type
 * @param client - A client allowed to call `public.project_primary_host`, the service-role client in every caller; host mode alone calls it
 * @returns The decision of {@link resolveServedProject}
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` naming the variable of an unusable mode, or `SITE_URL` when it is unset
 * @throws The client's error when the primary-host lookup fails, and the decision's own errors
 */
export async function servedProject(
  projectId: unknown,
  client: Pick<SupabaseClient, 'rpc'>
): Promise<ServedProjectDecision> {
  const mode = usableProjectResolution();
  const siteUrl = requireEnv('SITE_URL', Deno.env.get('SITE_URL'));
  return resolveServedProject(projectId, {
    mode,
    siteUrl,
    async primaryHost(id) {
      // The argument name is the SQL function's parameter name.
      const { data, error } = await client.rpc('project_primary_host', { p_project_id: id });
      if (error) throw error;
      return typeof data === 'string' && data !== '' ? data : null;
    }
  });
}

/**
 * The function's mode, read from its environment.
 *
 * @returns The mode, or the variable that makes the configuration unusable
 */
export function projectResolution(): ProjectResolution {
  return readProjectResolution({
    projectResolution: Deno.env.get('PROJECT_RESOLUTION'),
    publicProjectId: Deno.env.get('PUBLIC_PROJECT_ID'),
    adminOrigin: Deno.env.get('ADMIN_ORIGIN')
  });
}

/**
 * The origin the Admin App is served on, for a link of the deployment's own: `ADMIN_ORIGIN` in host mode, `SITE_URL` in single mode.
 *
 * @throws {Error & { code: string; variable: string }} `ERR_ENV_UNCONFIGURED` naming the variable of an unusable mode, or `SITE_URL` when it is unset in single mode
 */
export function readAdminOrigin(): string {
  const mode = usableProjectResolution();
  return mode.mode === 'host' ? mode.adminOrigin : requireEnv('SITE_URL', Deno.env.get('SITE_URL'));
}

/** The function's mode. Throws `ERR_ENV_UNCONFIGURED` naming the variable of an unusable one, and no value. */
function usableProjectResolution(): Exclude<ProjectResolution, { mode: 'unusable' }> {
  const mode = projectResolution();
  if (mode.mode !== 'unusable') return mode;
  throw Object.assign(new Error(`The function's project mode is unusable: ${mode.variable}.`), {
    code: 'ERR_ENV_UNCONFIGURED',
    variable: mode.variable
  });
}

/**
 * A project {@link servedProject} does not serve for want of a verified primary host, for an operation that builds no link and so needs no origin.
 *
 * @param projectId - The project the request names, of any type
 * @param client - A client that reads every row of `public.projects`, the service-role client in every caller
 * @returns The decision of {@link resolveHostlessProject}
 * @throws The client's error when the project cannot be read
 */
export async function hostlessProject(
  projectId: unknown,
  client: Pick<SupabaseClient, 'from'>
): Promise<{ projectId: string; origin: null } | null> {
  return resolveHostlessProject(projectId, {
    mode: projectResolution(),
    async projectStatus(id) {
      const { data, error } = await client.from('projects').select('status').eq('id', id).maybeSingle();
      if (error) throw error;
      return data === null ? null : data.status;
    }
  });
}
