import { projectLocales } from './projectLocales';
import type { createAdminWriter, SetProjectLocalesOutcome } from '#lib/api/adminWriter.ts';
import type { ProjectLocalesSource } from './projectLocales';

/**
 * Change a project's locale subset through the given writer and, after a `success`, drop this process's memo entry of that project so its next request reads the new value.
 *
 * The memo keeps a project's locales for a window of 10 seconds, so without the drop the server that made the change would serve the old subset for up to one window. Other server processes follow within their own window. This is the call an Admin App page that edits a project's locales makes (see phase 268).
 * @param writer - The admin writer of the signed-in caller.
 * @param projectId - The project.
 * @param locales - The offered locales, in order, or null to offer every supported locale.
 * @param defaultLocale - The default locale.
 * @param source - The memo to refresh. Default: this server's {@link projectLocales}.
 * @returns The writer's outcome. Any outcome but `success` leaves the memo as it is, and so does a rejection, which propagates.
 */
export async function setProjectLocalesAndRefresh(
  writer: Pick<ReturnType<typeof createAdminWriter>, 'setProjectLocales'>,
  projectId: string,
  locales: ReadonlyArray<string> | null,
  defaultLocale: string,
  source: Pick<ProjectLocalesSource, 'forget'> = projectLocales
): Promise<SetProjectLocalesOutcome> {
  const outcome = await writer.setProjectLocales(projectId, locales, defaultLocale);
  if (outcome.type === 'success') source.forget(projectId);
  return outcome;
}
