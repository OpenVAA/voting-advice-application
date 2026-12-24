/** The export and import of the whole project as one file. The page itself reads nothing. */

import { PROJECT_TRANSFER } from '#lib/admin/project/projectTransfer.ts';
import { transferActions } from '#lib/server/admin/collectionRoutes.ts';
import { projectReader } from '#lib/server/admin/projectTransfer.ts';

export const actions = transferActions(
  PROJECT_TRANSFER,
  (writer, commit) => writer.importProject(commit),
  projectReader
);
