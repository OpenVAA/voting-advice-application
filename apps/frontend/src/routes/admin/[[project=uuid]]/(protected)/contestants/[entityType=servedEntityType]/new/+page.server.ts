/** What a new candidate or party can refer to, and what its first nomination can be made of. */

import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { collectionNewLoad } from '#lib/server/admin/collectionRoutes.ts';
import { readNominationChoices } from '#lib/server/admin/nominations.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { PageServerLoadEvent } from './$types';

const loadEditor = collectionNewLoad(({ entityType }) => CONTESTANTS[entityType as ServedEntityType]);

export async function load(event: PageServerLoadEvent) {
  const { admitted } = await event.parent();
  if (!admitted) return { ...(await loadEditor(event)), choices: null, choicesFailed: false, mayConfirm: false };
  const writer = createAdminWriter(event);
  const [editor, choices, mayNominate, mayConfirm] = await Promise.all([
    loadEditor(event),
    readNominationChoices(writer, event.params.entityType),
    writer.callerMayOnProject('project.edit_nominations'),
    writer.callerMayOnProject('nomination.confirm')
  ]);
  return {
    ...editor,
    choices: mayNominate ? choices : null,
    choicesFailed: mayNominate && choices === null,
    mayConfirm
  };
}
