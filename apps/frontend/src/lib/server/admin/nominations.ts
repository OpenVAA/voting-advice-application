/** An entity's nominations on its page in the Admin App, as the page loads them. An entity of any type has them, and the caller names it, never the browser. */

import { DEFAULT_NOMINATION_SHAPE, ENTITY_TYPE, isNominableInShape } from '@openvaa/data';
import { z } from 'zod';
import { internalError } from './actionFailures';
import type { EntityType, NominationShape } from '@openvaa/data';
import type {
  EntityNominationsData,
  NominationChoices,
  NominationParent
} from '#lib/admin/nominations/nominationDraft.ts';
import type { AdminWriter, CollectionTable } from '#lib/api/adminWriter.ts';

const LOG_PREFIX = '[Admin App nominations]';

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
): Promise<EntityNominationsData> {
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
  const organizationNames = new Map(organizations.map(({ id, name }) => [id, name]));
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
      .filter(({ shape }) => isNominableInShape(shape, type)),
    constituencies: Object.fromEntries(constituencies.map(({ id, name }) => [id, name])),
    parents: [
      ...organizations.map(({ id, name }): NominationParent => ({ type: 'organization', id, name })),
      ...factions.map(({ id, name, organization_id }): NominationParent => ({
        type: 'faction',
        id,
        name,
        of: organizationNames.get(organization_id ?? '') ?? null
      })),
      ...alliances.map(({ id, name }): NominationParent => ({ type: 'alliance', id, name }))
    ]
  };
}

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
