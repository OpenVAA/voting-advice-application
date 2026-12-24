/**
 * The project a universal load builds its adapters for.
 */

import { error } from '@sveltejs/kit';

/**
 * The project a universal load builds adapters for; a `null` or absent project (a deployment-host request that names none) is a 404.
 * @param projectId - The project the load's server data or `parent()` names.
 * @returns The project.
 * @throws A SvelteKit `HttpError` 404 when no project is named.
 */
export function projectOfLoad(projectId: string | null | undefined): string {
  if (projectId == null) error(404);
  return projectId;
}
