/** Who the open project's apps are open to, for the Admin App's front page. */

import { log } from '@openvaa/app-shared';
import { projectAccessOf } from '#lib/admin/projectAccess.ts';
import { settingOf } from './projectSetup';
import type { ProjectAccess } from '#lib/admin/projectAccess.ts';
import type { AdminWriter } from '#lib/api/adminWriter.ts';

/**
 * Read who the project's apps are open to.
 * @param writer - The admin's writer.
 * @returns The access, or `null` when the project or its settings could not be read, which is logged.
 */
export async function readProjectAccess(
  writer: Pick<AdminWriter, 'getProjectSettings' | 'getStoredSettings'>
): Promise<ProjectAccess | null> {
  let answers;
  try {
    answers = await Promise.all([writer.getProjectSettings(), writer.getStoredSettings()]);
  } catch (err) {
    log.error('[Admin App home] The access of the project could not be read.', { err });
    return null;
  }
  const [project, settings] = answers;
  if (project.type !== 'success' || settings.type !== 'success') {
    log.error('[Admin App home] The access of the project could not be read.');
    return null;
  }
  const { status, open_for_voters: openForVoters } = project.project;
  return projectAccessOf({
    status,
    openForVoters,
    contestantApp: settingOf(settings.settings, 'access.contestantApp') === true,
    underMaintenance: settingOf(settings.settings, 'access.underMaintenance') === true
  });
}
