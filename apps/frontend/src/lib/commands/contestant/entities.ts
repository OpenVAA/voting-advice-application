import { EntityNamesSchema } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { ContestantSchema, IdSchema, VersionSchema } from '../schemas';
import type { CommandRegistry } from '../command.type';

const TextsSchema = z.record(z.string(), z.string());

/** One answer. Its value is of any form here, a file included: the database checks it against its question. */
const AnswerSchema = z.strictObject({
  value: z.unknown().default(null),
  info: TextsSchema.nullable().optional()
});

/** A new image, or `null` to remove the stored one. */
const ImageSchema = z.strictObject({ file: z.file() }).nullable().optional();

const PropertiesWriteSchema = z.strictObject({ locale: z.string().optional(), expectedVersion: VersionSchema });

const ParentSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('entity'), entityType: z.enum(ENTITY_TYPE), entityId: IdSchema }),
  z.strictObject({ kind: z.literal('other'), name: z.string() }),
  z.strictObject({ kind: z.literal('keep') })
]);

/** The Commands on an entity the user edits. */
export const ENTITY_COMMANDS = {
  updateAnswers: {
    description:
      'Save answers of a candidate or an organization. A text is given by language, such as { "en": "Yes" }, a choice by its id. An answer of null removes the stored one.',
    payload: z.strictObject({
      target: ContestantSchema,
      answers: z.record(IdSchema, AnswerSchema.nullable()),
      expectedVersion: VersionSchema
    }),
    effect: 'change',
    large: true
  },
  updateEntityProperties: {
    description: 'Save the image and names of a candidate, or the image, names and colour of an organization.',
    payload: z.union([
      PropertiesWriteSchema.extend({
        target: ContestantSchema.extend({ type: z.literal('candidate') }),
        properties: z.strictObject({
          image: ImageSchema,
          firstName: z.string().optional(),
          lastName: z.string().optional()
        })
      }),
      PropertiesWriteSchema.extend({
        target: ContestantSchema.extend({ type: z.literal('organization') }),
        properties: z.strictObject({
          image: ImageSchema,
          name: TextsSchema.nullable().optional(),
          shortName: TextsSchema.nullable().optional(),
          color: z.strictObject({ normal: z.string() }).nullable().optional()
        })
      })
    ]),
    effect: 'change',
    large: true
  },
  setEntityNominations: {
    description: 'Save the whole set of nominations of a candidate or an organization. One left out is removed.',
    payload: z.strictObject({
      target: ContestantSchema,
      nominations: z.array(
        z.strictObject({
          id: IdSchema.optional(),
          electionId: IdSchema,
          constituencyId: IdSchema,
          electionSymbol: z.string(),
          parent: ParentSchema
        })
      ),
      // Whole nominations are taken, and only what the write compares is kept.
      readFrom: z.array(z.object({ id: IdSchema, updatedAt: VersionSchema, writable: z.boolean() }))
    }),
    effect: 'change'
  },
  requestNameChange: {
    description: 'Ask an administrator to change the name of a confirmed candidate or organization.',
    payload: ContestantSchema.extend({
      names: EntityNamesSchema
    }),
    effect: 'change'
  }
} as const satisfies CommandRegistry;
