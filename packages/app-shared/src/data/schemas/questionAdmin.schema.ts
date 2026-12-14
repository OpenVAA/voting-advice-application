import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import {
  INTERCHANGE_CATEGORY_TYPES,
  INTERCHANGE_ENTITY_TYPES,
  INTERCHANGE_QUESTION_TYPES
} from '../interchange/questionInterchange.schema';

/**
 * The rows and payloads an administrator's question management reads and sends: a question category and a question as the admin's session selects them, a question as the question editor reads it, the columns a question write may name, the answer counts per question, and the reorder payload the list sends.
 *
 * Every object is strict at its own level, because strictness does not descend: a column the select adds without this file following is a refused row rather than a silently dropped field. Every version is the `updated_at` string exactly as PostgREST delivered it, passed back unchanged with every write so a concurrent edit is refused.
 */

/** The most categories one reorder names. */
export const MAX_REORDER_CATEGORIES = 1000;

/** The most questions one category of a reorder names. */
export const MAX_REORDER_QUESTIONS = 5000;

/** A uuid, in any letter case. */
const UuidSchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

/** A version: an `updated_at` string as PostgREST delivered it. */
const VersionSchema = z.string().min(1);

/** A list of row ids a category or question is scoped to; null or empty means all. */
const IdListSchema = z.array(z.string()).nullable();

/** One choice of a choice question as stored. The id is a string or, outside ranking questions, a number; a label is text by locale or plain text. Keys the admin does not edit are kept. */
export const AdminChoiceSchema = z.looseObject({
  id: z.union([z.string(), z.number()]),
  label: z.union([z.string(), LocalizedStringSchema]),
  normalizableValue: z.number().optional()
});

/** One choice of a choice question as stored. */
export type AdminChoice = z.infer<typeof AdminChoiceSchema>;

/** The columns a category and a question share. */
const sharedColumns = {
  id: z.string(),
  external_id: z.string().nullable(),
  name: LocalizedStringSchema.nullable(),
  short_name: LocalizedStringSchema.nullable(),
  info: LocalizedStringSchema.nullable(),
  election_ids: IdListSchema,
  constituency_ids: IdListSchema,
  entity_type: z.array(z.enum(INTERCHANGE_ENTITY_TYPES)).nullable(),
  sort_order: z.number().nullable(),
  draft: z.boolean(),
  updated_at: VersionSchema
};

/**
 * A question category as the admin's question list and editor read it. `updated_at` is the version every write of the row carries unchanged.
 */
export const AdminQuestionCategoryRowSchema = z.strictObject({
  ...sharedColumns,
  category_type: z.enum(INTERCHANGE_CATEGORY_TYPES)
});

/** A question category row. */
export type AdminQuestionCategoryRow = z.infer<typeof AdminQuestionCategoryRowSchema>;

/**
 * A question as the admin's question list and editor read it. `updated_at` is the version every write of the row carries unchanged.
 */
export const AdminQuestionRowSchema = z.strictObject({
  ...sharedColumns,
  category_id: z.string(),
  type: z.enum(INTERCHANGE_QUESTION_TYPES),
  choices: z.array(AdminChoiceSchema).nullable()
});

/** A question row. */
export type AdminQuestionRow = z.infer<typeof AdminQuestionRowSchema>;

/** A question as the question editor reads it: the list row plus the columns the editor writes. */
export const AdminQuestionEditorRowSchema = AdminQuestionRowSchema.extend({
  custom_data: z.record(z.string(), z.unknown()).nullable(),
  allow_open: z.boolean().nullable(),
  required: z.boolean().nullable()
});

/** A question editor row. */
export type AdminQuestionEditorRow = z.infer<typeof AdminQuestionEditorRowSchema>;

/** The columns a question write may name. The id, the version, the external id and the draft flag are never among them. */
export type AdminQuestionFields = Partial<
  Pick<
    AdminQuestionEditorRow,
    | 'name'
    | 'short_name'
    | 'info'
    | 'type'
    | 'category_id'
    | 'choices'
    | 'election_ids'
    | 'constituency_ids'
    | 'entity_type'
    | 'allow_open'
    | 'required'
    | 'custom_data'
    | 'sort_order'
  >
>;

/** The columns {@link AdminQuestionCategoryRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_CATEGORY_COLUMNS = Object.keys(AdminQuestionCategoryRowSchema.shape).join(',');

/** The columns {@link AdminQuestionRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_COLUMNS = Object.keys(AdminQuestionRowSchema.shape).join(',');

/** The columns {@link AdminQuestionEditorRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_EDITOR_COLUMNS = Object.keys(AdminQuestionEditorRowSchema.shape).join(',');

/**
 * The answer counts per question the admin's question list and delete dialog read: how many candidates and organizations answered each question.
 */
export const QuestionAnswerCountsSchema = z.array(
  z.strictObject({
    question_id: UuidSchema,
    candidate_count: z.number().int().nonnegative(),
    organization_count: z.number().int().nonnegative()
  })
);

/** The answer counts per question. */
export type QuestionAnswerCounts = z.infer<typeof QuestionAnswerCountsSchema>;

/**
 * The order the admin's question list sends: for 1 to {@link MAX_REORDER_CATEGORIES} categories, in their new order, the ids of their questions in their new order, at most {@link MAX_REORDER_QUESTIONS} each. The payload is client-built, so the server parses it before reading it.
 */
export const QuestionReorderPayloadSchema = z
  .array(
    z.strictObject({
      category_id: UuidSchema,
      question_ids: z.array(UuidSchema).max(MAX_REORDER_QUESTIONS)
    })
  )
  .min(1)
  .max(MAX_REORDER_CATEGORIES);

/** A reorder payload. */
export type QuestionReorderPayload = z.infer<typeof QuestionReorderPayloadSchema>;
