import { hasAnyGrant } from '#lib/auth/index.ts';
import type { UserProject } from '@openvaa/app-shared';
import type { GrantShape } from '#lib/auth/index.ts';

/**
 * The projects whose role is one of the accepted grant shapes, ordered by stored name and then id.
 * @param projects - The caller's projects.
 * @param accepted - The accepted grant shapes.
 * @returns The accepted projects, archived ones among them, in a new array.
 */
export function acceptedProjects(
  projects: ReadonlyArray<UserProject>,
  accepted: ReadonlyArray<GrantShape>
): Array<UserProject> {
  return projects
    .filter((project) => hasAnyGrant([{ ...project.role, target_type: null, target_id: null }], accepted))
    .sort((a, b) => compare(a.name, b.name) || compare(a.project_id, b.project_id));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
