/**
 * An entity's nominations on its page in the Admin App: what the page loads, and the two actions that write one. An entity of any type has them, and the caller names it, never the browser.
 *
 * - `saveNomination` adds or edits: `{ type: 'saved', parentsCreated }`.
 * - `deleteNomination` removes: `{ type: 'deleted' }`.
 *
 * Both answer a refusal with its reason, one of `NominationRefusal`, as `fail(422, { type: 'refused', reason })`, or with status 409 for `changed` and 404 for `not-found`; 400 for a malformed form, 403 or 500.
 */

import { NominationInputSchema } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE, ENTITY_TYPE } from '@openvaa/data';
import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { admits } from '#lib/admin/nominations/nominationDraft.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { badInput, forbidden, internalError } from './actionFailures';
import { jsonFieldOf, versionOf } from './formFields';
import { adminFormAction } from './requireAdminAction';
import type { NominationPanelElement } from '@openvaa/app-shared';
import type { EntityType, NominationShape } from '@openvaa/data';
import type { RequestEvent } from '@sveltejs/kit';
import type { NominationRefusal } from '#lib/admin/nominations/labels.ts';
import type { NominationChoices, NominationParent } from '#lib/admin/nominations/nominationDraft.ts';
import type { AdminWriter, CollectionTable } from '#lib/api/adminWriter.ts';

const LOG_PREFIX = '[Admin App nominations]';

/** What an entity's page is given of its nominations. `nominations` and `choices` are null when they could not be read. */
export type EntityNominations = {
  nominations: Array<NominationPanelElement> | null;
  choices: NominationChoices | null;
  /** Whether the caller may add, edit and remove nominations. */
  mayEdit: boolean;
  /** Whether the caller may confirm them. */
  mayConfirm: boolean;
};

const NameSchema = z.record(z.string(), z.string()).nullable();
const IdsSchema = z.array(z.string()).nullable();
const ElectionRowSchema = z.object({
  id: z.string(),
  name: NameSchema,
  nomination_shape: z.string().nullable(),
  constituency_group_ids: IdsSchema,
  multiple_rounds: z.boolean().nullable(),
  current_round: z.number().nullable()
});
const GroupRowSchema = z.object({ id: z.string(), constituency_ids: IdsSchema });
const NamedRowSchema = z.object({
  id: z.string(),
  name: NameSchema,
  organization_id: z.string().nullable().optional()
});

/**
 * Read an entity's nominations and what they can be made of.
 * @param writer - The admin's writer.
 * @param type - The entity's type.
 * @param id - The entity.
 */
export async function readEntityNominations(
  writer: AdminWriter,
  type: EntityType,
  id: string
): Promise<EntityNominations> {
  const [panel, choices, mayEdit, mayConfirm] = await Promise.all([
    writer.getNominationPanel(type, id),
    readNominationChoices(writer, type),
    writer.callerMayOnProject('project.edit_nominations'),
    writer.callerMayOnProject('nomination.confirm')
  ]);
  return { nominations: panel.type === 'success' ? panel.nominations : null, choices, mayEdit, mayConfirm };
}

/**
 * Read what a nomination of a type of entity can be made of: the elections that admit the type, their constituencies, and the entities it can be under.
 * @param writer - The admin's writer.
 * @param type - The nominated entity's type.
 * @returns The choices, or null when a read failed.
 */
export async function readNominationChoices(writer: AdminWriter, type: EntityType): Promise<NominationChoices | null> {
  const isCandidate = type === ENTITY_TYPE.Candidate;
  const [elections, groups, constituencies, organizations, factions, alliances] = await Promise.all([
    read(
      writer,
      'elections',
      ['name', 'nomination_shape', 'constituency_group_ids', 'multiple_rounds', 'current_round'],
      ElectionRowSchema
    ),
    read(writer, 'constituency_groups', ['constituency_ids'], GroupRowSchema),
    read(writer, 'constituencies', ['name'], NamedRowSchema),
    isCandidate ? read(writer, 'organizations', ['name'], NamedRowSchema) : [],
    isCandidate ? read(writer, 'factions', ['name', 'organization_id'], NamedRowSchema) : [],
    type === ENTITY_TYPE.Organization ? read(writer, 'alliances', ['name'], NamedRowSchema) : []
  ]);
  if (!elections || !groups || !constituencies || !organizations || !factions || !alliances) return null;

  const members = new Map(groups.map((group) => [group.id, group.constituency_ids ?? []]));
  const partyNames = new Map(organizations.map(({ id, name }) => [id, name]));
  return {
    elections: elections
      .map(({ id, name, nomination_shape, constituency_group_ids, multiple_rounds, current_round }) => ({
        id,
        name,
        shape: (nomination_shape ?? DEFAULT_NOMINATION_SHAPE) as NominationShape,
        constituencies: [...new Set((constituency_group_ids ?? []).flatMap((group) => members.get(group) ?? []))],
        round: current_round ?? 1,
        multipleRounds: multiple_rounds === true
      }))
      .filter(({ shape }) => admits(shape, type)),
    constituencies: Object.fromEntries(constituencies.map(({ id, name }) => [id, name])),
    parents: [
      ...organizations.map(({ id, name }): NominationParent => ({ type: 'organization', id, name })),
      ...factions.map(({ id, name, organization_id }): NominationParent => ({
        type: 'faction',
        id,
        name,
        of: partyNames.get(organization_id ?? '') ?? null
      })),
      ...alliances.map(({ id, name }): NominationParent => ({ type: 'alliance', id, name }))
    ]
  };
}

/** Every row of a table as the choices need it, or null when it could not be read. */
async function read<TRow>(
  writer: AdminWriter,
  table: CollectionTable,
  columns: ReadonlyArray<string>,
  schema: z.ZodType<TRow>
): Promise<Array<TRow> | null> {
  const outcome = await writer.listCollectionRows(table, columns);
  if (outcome.type !== 'success') return null;
  const rows = z.array(schema).safeParse(outcome.rows);
  return rows.success ? rows.data : reported(table);
}

function reported(table: CollectionTable): null {
  internalError(LOG_PREFIX, `choices.${table}`);
  return null;
}

/**
 * The actions `saveNomination` and `deleteNomination` of an entity's page.
 * @param entityOf - The entity the event's parameters name.
 */
export function nominationActions<TEvent extends RequestEvent>(
  entityOf: (event: TEvent) => { type: EntityType; id: string }
) {
  return {
    saveNomination: adminFormAction(async (event: TEvent, form, writer) => {
      const nomination = jsonFieldOf(form.get('nomination'), NominationInputSchema);
      const stored = storedOf(form);
      if (!nomination || (form.has('nominationId') && !stored)) return badInput();
      const { type, id } = entityOf(event);
      const outcome = await writer.saveNomination(type, id, nomination, stored ?? undefined);
      if (outcome.type === 'saved') return { type: 'saved' as const, parentsCreated: outcome.parentsCreated };
      return refusal(outcome.type, 'saveNomination');
    }),
    deleteNomination: adminFormAction(async (_event: TEvent, form, writer) => {
      const stored = storedOf(form);
      if (!stored) return badInput();
      const outcome = await writer.deleteNomination(stored);
      return outcome.type === 'deleted' ? { type: 'deleted' as const } : refusal(outcome.type, 'deleteNomination');
    })
  };
}

/** The stored nomination a form names, with the version it was read at, or null. */
function storedOf(form: FormData): { id: string; version: string } | null {
  const id = form.get('nominationId');
  const version = versionOf(form, 'version');
  return isCanonicalUuid(id) && version ? { id, version } : null;
}

function refusal(reason: NominationRefusal | 'forbidden' | 'failure', call: string) {
  if (reason === 'forbidden') return forbidden();
  if (reason === 'failure') return internalError(LOG_PREFIX, call);
  const status = reason === 'changed' ? 409 : reason === 'not-found' ? 404 : 422;
  return fail(status, { type: 'refused' as const, reason });
}
