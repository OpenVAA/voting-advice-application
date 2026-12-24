import { page } from '$app/state';

/**
 * The project of the current page, read from `page.data.projectId` when called. It is never cached: on the deployment host the project changes with client-side navigation.
 * @returns The page's project.
 * @throws `No project on this page` when the page names none.
 */
export function requirePageProjectId(): string {
  const projectId = pageProjectIdOrNull();
  if (projectId === null) throw new Error('No project on this page');
  return projectId;
}

/**
 * The project of the current page, read from `page.data.projectId` when called, or `null` on a projectless page.
 * @returns The page's project, or `null` when it names none.
 */
export function pageProjectIdOrNull(): string | null {
  return page.data?.projectId ?? null;
}
