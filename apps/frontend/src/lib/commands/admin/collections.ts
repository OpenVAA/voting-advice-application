import { NominationInputSchema, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { RowDeletionSchema } from '#lib/api/adminWriter.ts';
import { NOT_PREVIEWED } from './notPreviewed';
import { EmailSchema, IdSchema, VersionedRowSchema, VersionSchema } from '../schemas';
import type { ContestantInvitationInput } from '@openvaa/app-shared';
import type { EntityAnswerChange } from '#lib/admin/collections/entityForm.ts';
import type { CollectionName } from '#lib/api/adminWriter.ts';
import type { CommandRegistry } from '../command.type';

/** The collections whose rows are edited one by one, by table. */
export const COLLECTION_NAMES = [
  'elections',
  'constituency_groups',
  'constituencies',
  'candidates',
  'organizations',
  'factions',
  'alliances'
] as const satisfies ReadonlyArray<CollectionName>;

const CollectionSchema = z.enum(COLLECTION_NAMES);

/** The values of a row's fields by key, as `checkCollectionValues` takes them. The collection's description says which form each field has. */
const RowValuesSchema = z.record(
  z.string(),
  z.union([z.string().trim(), z.boolean(), z.array(z.string()), z.record(z.string(), z.string().trim())])
);

/** The changed answers of an entity by question id, null to remove one. The database checks each value against its question. */
const AnswersSchema: z.ZodType<Record<string, EntityAnswerChange>> = z.record(
  IdSchema,
  z.strictObject({ value: z.json(), info: z.json().optional() }).nullable()
);

const ContestantInvitationSchema: z.ZodType<ContestantInvitationInput> = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('code') }),
  z.strictObject({ mode: z.literal('email'), email: EmailSchema })
]);

/** An entity of any type. */
export const EntitySchema = z.strictObject({ type: z.enum(ENTITY_TYPE), id: IdSchema });

const RowOfSchema = z.strictObject({ collection: CollectionSchema, id: IdSchema });

/** The Commands that change the electoral structure, the entities and their nominations. */
export const COLLECTION_COMMANDS = {
  createRow: {
    description: 'Add an election, a constituency group, a constituency, a faction or an alliance.',
    payload: z.strictObject({
      collection: CollectionSchema.exclude(['candidates', 'organizations']),
      values: RowValuesSchema
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  createContestant: {
    description: 'Add a candidate or a party, with a first nomination and an invitation when they are given.',
    payload: z.strictObject({
      entityType: z.enum(SERVED_ENTITY_TYPES),
      values: RowValuesSchema,
      nomination: NominationInputSchema.optional(),
      invitation: ContestantInvitationSchema.optional()
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveRow: {
    description:
      'Edit an election, a constituency group, a constituency, a candidate, a party, a faction or an alliance. What is left out is kept.',
    payload: RowOfSchema.extend({
      expectedVersion: VersionSchema,
      values: RowValuesSchema,
      image: z.file().nullable().optional(),
      answers: AnswersSchema.optional(),
      answerImages: z.record(IdSchema, z.file().nullable()).optional()
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED },
    large: true
  },
  previewRowDeletion: {
    description: 'Tell what deleting a row would change or what stands in its way, and change nothing.',
    payload: RowOfSchema,
    effect: 'read',
    programUse: { tool: false, reason: 'A program deletes no rows, so it has no use for what a deletion would do.' }
  },
  deleteRow: {
    description: 'Delete a row, when that does exactly what its preview told.',
    payload: RowOfSchema.extend({ expected: RowDeletionSchema }),
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  moveConstituencies: {
    description: 'Move constituencies to lie inside another, larger one. All are moved, or none is.',
    payload: z.strictObject({
      rows: z
        .array(z.strictObject({ id: IdSchema, expectedVersion: VersionSchema }))
        .min(1)
        .max(500),
      parent: IdSchema
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  saveNomination: {
    description: 'Nominate an entity in an election and a constituency, or edit one of its nominations.',
    payload: z.strictObject({
      entity: EntitySchema,
      nomination: NominationInputSchema,
      stored: VersionedRowSchema.optional()
    }),
    effect: 'change',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  },
  deleteNomination: {
    description: 'Remove a nomination.',
    payload: VersionedRowSchema,
    effect: 'delete',
    programUse: { tool: false, reason: NOT_PREVIEWED }
  }
} as const satisfies CommandRegistry;
