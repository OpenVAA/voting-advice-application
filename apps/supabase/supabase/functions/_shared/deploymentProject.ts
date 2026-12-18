/**
 * Whether a request names the project a deployment pins: the single-mode rule of the served-project decision. Its one caller is `resolveServedProject` in `./servedProject.ts`, through which the three mailing functions, `account-access`, `send-email` and `contestant-admin`, apply it.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses, and is imported by relative path (`./deploymentProject.ts`) from `servedProject.ts` alone.
 */

import { isUuid } from './guards.ts';

/**
 * Whether the project a request names is the deployment's.
 *
 * @param projectId - The project the request names, of any type
 * @param configured - The deployment's `PUBLIC_PROJECT_ID`
 * @returns True only when `configured` is a uuid and `projectId` is a string that, trimmed, names the same project, compared without case
 */
export function isDeploymentProject(projectId: unknown, configured: string): boolean {
  return (
    isUuid(configured) && typeof projectId === 'string' && projectId.trim().toLowerCase() === configured.toLowerCase()
  );
}
