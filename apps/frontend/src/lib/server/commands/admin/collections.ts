import { fail } from '@sveltejs/kit';
import { COLLECTIONS } from '#lib/admin/collections/collections.ts';
import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { createRow, deleteRow, previewDelete, saveRow } from '#lib/server/admin/collectionPages.ts';
import { moveConstituencies } from '#lib/server/admin/constituencyTree.ts';
import type { NominationRefusal } from '#lib/admin/nominations/labels.ts';
import type { COLLECTION_COMMANDS } from '#lib/commands/admin/collections.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/** The prefix of the records the Commands on nominations log. */
const NOMINATIONS_LOG_PREFIX = '[Admin App nominations]';

/**
 * The Commands on the electoral structure, the entities and their nominations. Those on rows answer what the functions of `collectionPages.ts` do.
 *
 * - `createContestant` answers with the registration code when it made one, which is told nowhere else.
 * - `saveNomination` adds or edits: `{ type: 'saved', parentsCreated }`, and `deleteNomination` removes: `{ type: 'deleted' }`. Both answer a refusal with its reason, one of `NominationRefusal`, as `fail(422, { type: 'refused', reason })`, or with status 409 for `changed` and 404 for `not-found`; 403 or 500 otherwise.
 */
export const collectionCommands = {
  createRow: ({ writer, locales }, { collection, values }) =>
    createRow(COLLECTIONS[collection], writer, values, locales),

  /** All are saved, the nomination and the invitation included, or nothing is. */
  createContestant: ({ writer, locales }, { entityType, values, nomination, invitation }) =>
    createRow(CONTESTANTS[entityType], writer, values, locales, (columns) =>
      writer.createContestant(`${entityType}s`, columns, nomination ?? null, invitation ?? null)
    ),

  saveRow: ({ writer, locales }, { collection, ...edit }) => saveRow(COLLECTIONS[collection], writer, edit, locales),

  previewRowDeletion: ({ writer }, { collection, id }) => previewDelete(COLLECTIONS[collection], writer, id),

  deleteRow: ({ writer }, { collection, id, expected }) => deleteRow(COLLECTIONS[collection], writer, id, expected),

  moveConstituencies: ({ writer }, { rows, parent }) => moveConstituencies(writer, rows, parent),

  saveNomination: async ({ writer }, { entity, nomination, stored }) => {
    const outcome = await writer.saveNomination(entity.type, entity.id, nomination, stored);
    return outcome.type === 'saved'
      ? { type: 'saved' as const, parentsCreated: outcome.parentsCreated }
      : nominationRefusal(outcome.type, 'saveNomination');
  },

  deleteNomination: async ({ writer }, stored) => {
    const outcome = await writer.deleteNomination(stored);
    return outcome.type === 'deleted'
      ? { type: 'deleted' as const }
      : nominationRefusal(outcome.type, 'deleteNomination');
  }
} satisfies CommandHandlers<typeof COLLECTION_COMMANDS, AdminCommandContext>;

function nominationRefusal(reason: NominationRefusal | 'forbidden' | 'failure', call: string) {
  if (reason === 'forbidden') return forbidden();
  if (reason === 'failure') return internalError(NOMINATIONS_LOG_PREFIX, call);
  const status = reason === 'changed' ? 409 : reason === 'not-found' ? 404 : 422;
  return fail(status, { type: 'refused' as const, reason });
}
