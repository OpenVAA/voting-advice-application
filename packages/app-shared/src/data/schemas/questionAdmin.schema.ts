import { ENTITY_TYPE, QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';

/**
 * The rows and payloads an administrator's question management reads and sends: a question category and a question as the admin's session selects them, a question as the question editor reads it, both with every column an export or an import reads, the columns a question write may name, the answer counts per question, the reorder payload the list sends, and what the import's answer-fit check and commit answer.
 *
 * Every object is strict at its own level, because strictness does not descend: a column the select adds without this file following is a refused row rather than a silently dropped field. Every version is the `updated_at` string exactly as PostgREST delivered it, passed back unchanged with every write so a concurrent edit is refused.
 *
 * Every top-level schema construction is marked pure and written without object spreads, so a bundle that imports the package root without using the Admin App's question management leaves the schemas out.
 */

/** The most categories one reorder names. */
export const MAX_REORDER_CATEGORIES = 1000;

/** The most questions one category of a reorder names. */
export const MAX_REORDER_QUESTIONS = 5000;

/** A version: an `updated_at` string as PostgREST delivered it. */
const VersionSchema = /* @__PURE__ */ z.string().min(1);

/** A list of row ids a category or question is scoped to; null or empty means all. */
const IdListSchema = /* @__PURE__ */ z.array(/* @__PURE__ */ z.string()).nullable();

/** One choice of a choice question as stored. The id is a string, as `@openvaa/data` requires; a label is text by locale or plain text. Keys the admin does not edit are kept. */
export const AdminChoiceSchema = /* @__PURE__ */ z.looseObject({
  id: /* @__PURE__ */ z.string(),
  label: /* @__PURE__ */ z.union([/* @__PURE__ */ z.string(), LocalizedStringSchema]),
  normalizableValue: /* @__PURE__ */ z.number().optional()
});

/** One choice of a choice question as stored. */
export type AdminChoice = z.infer<typeof AdminChoiceSchema>;

/** The columns a category and a question share. */
function sharedColumns() {
  return {
    id: z.string(),
    external_id: z.string().nullable(),
    name: LocalizedStringSchema.nullable(),
    short_name: LocalizedStringSchema.nullable(),
    info: LocalizedStringSchema.nullable(),
    election_ids: IdListSchema,
    constituency_ids: IdListSchema,
    entity_type: z.array(z.enum(ENTITY_TYPE)).nullable(),
    sort_order: z.number().nullable(),
    draft: z.boolean(),
    updated_at: VersionSchema
  };
}

/** Build {@link AdminQuestionCategoryRowSchema}. */
function adminQuestionCategoryRowSchema() {
  return z.strictObject({
    ...sharedColumns(),
    category_type: z.enum(QUESTION_CATEGORY_TYPE)
  });
}

/** Build {@link AdminQuestionRowSchema}. */
function adminQuestionRowSchema() {
  return z.strictObject({
    ...sharedColumns(),
    category_id: z.string(),
    type: z.enum(QUESTION_TYPE),
    choices: z.array(AdminChoiceSchema).nullable()
  });
}

/**
 * A question category as the admin's question list and editor read it. `updated_at` is the version every write of the row carries unchanged.
 */
export const AdminQuestionCategoryRowSchema = /* @__PURE__ */ adminQuestionCategoryRowSchema();

/** A question category row. */
export type AdminQuestionCategoryRow = z.infer<typeof AdminQuestionCategoryRowSchema>;

/**
 * A question as the admin's question list and editor read it. `updated_at` is the version every write of the row carries unchanged.
 */
export const AdminQuestionRowSchema = /* @__PURE__ */ adminQuestionRowSchema();

/** A question row. */
export type AdminQuestionRow = z.infer<typeof AdminQuestionRowSchema>;

/** A question as the question editor reads it: the list row plus the columns the editor writes. */
export const AdminQuestionEditorRowSchema = /* @__PURE__ */ AdminQuestionRowSchema.extend({
  custom_data: /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.unknown()).nullable(),
  allow_open: /* @__PURE__ */ z.boolean().nullable(),
  required: /* @__PURE__ */ z.boolean().nullable()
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

/** The columns a question category write sets. A null list means every election, constituency or entity type. */
export type AdminQuestionCategoryFields = Pick<
  AdminQuestionCategoryRow,
  'name' | 'short_name' | 'info' | 'category_type' | 'election_ids' | 'constituency_ids' | 'entity_type'
>;

/** A JSON column whose value the interchange format validates, not this read. */
const JsonColumnSchema = /* @__PURE__ */ z.json();

/**
 * A question category with every column an export or an import reads: the list row plus its color, image, subtype, custom data and election rounds. `updated_at` is the row version an import carries unchanged.
 */
export const AdminQuestionCategoryInterchangeRowSchema = /* @__PURE__ */ AdminQuestionCategoryRowSchema.extend({
  color: JsonColumnSchema,
  image: JsonColumnSchema,
  subtype: /* @__PURE__ */ z.string().nullable(),
  custom_data: JsonColumnSchema,
  election_rounds: JsonColumnSchema
});

/** A question category row with every column an export or an import reads. */
export type AdminQuestionCategoryInterchangeRow = z.infer<typeof AdminQuestionCategoryInterchangeRowSchema>;

/**
 * A question with every column an export or an import reads: the editor row plus its color, image, subtype, settings and election rounds. `updated_at` is the row version an import carries unchanged.
 */
export const AdminQuestionInterchangeRowSchema = /* @__PURE__ */ AdminQuestionEditorRowSchema.extend({
  color: JsonColumnSchema,
  image: JsonColumnSchema,
  subtype: /* @__PURE__ */ z.string().nullable(),
  settings: JsonColumnSchema,
  election_rounds: JsonColumnSchema
});

/** A question row with every column an export or an import reads. */
export type AdminQuestionInterchangeRow = z.infer<typeof AdminQuestionInterchangeRowSchema>;

/** The columns {@link AdminQuestionCategoryRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_CATEGORY_COLUMNS = /* @__PURE__ */ Object.keys(AdminQuestionCategoryRowSchema.shape).join(
  ','
);

/** The columns {@link AdminQuestionRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_COLUMNS = /* @__PURE__ */ Object.keys(AdminQuestionRowSchema.shape).join(',');

/** The columns {@link AdminQuestionEditorRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_EDITOR_COLUMNS = /* @__PURE__ */ Object.keys(AdminQuestionEditorRowSchema.shape).join(',');

/** The columns {@link AdminQuestionCategoryInterchangeRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS = /* @__PURE__ */ Object.keys(
  AdminQuestionCategoryInterchangeRowSchema.shape
).join(',');

/** The columns {@link AdminQuestionInterchangeRowSchema} parses, comma-joined for a PostgREST select. */
export const ADMIN_QUESTION_INTERCHANGE_COLUMNS = /* @__PURE__ */ Object.keys(
  AdminQuestionInterchangeRowSchema.shape
).join(',');

/**
 * The answer counts per question the admin's question list and delete dialog read: how many candidates and organizations answered each question.
 */
export const QuestionAnswerCountsSchema = /* @__PURE__ */ z.array(
  /* @__PURE__ */ z.strictObject({
    question_id: /* @__PURE__ */ z.guid(),
    candidate_count: /* @__PURE__ */ z.number().int().nonnegative(),
    organization_count: /* @__PURE__ */ z.number().int().nonnegative()
  })
);

/** The answer counts per question. */
export type QuestionAnswerCounts = z.infer<typeof QuestionAnswerCountsSchema>;

/**
 * The order the admin's question list sends: for 1 to {@link MAX_REORDER_CATEGORIES} categories, in their new order, the ids of their questions in their new order, at most {@link MAX_REORDER_QUESTIONS} each. The payload is client-built, so the server parses it before reading it.
 */
export const QuestionReorderPayloadSchema = /* @__PURE__ */ z
  .array(
    /* @__PURE__ */ z.strictObject({
      category_id: /* @__PURE__ */ z.guid(),
      question_ids: /* @__PURE__ */ z.array(/* @__PURE__ */ z.guid()).max(MAX_REORDER_QUESTIONS)
    })
  )
  .min(1)
  .max(MAX_REORDER_CATEGORIES);

/** A reorder payload. */
export type QuestionReorderPayload = z.infer<typeof QuestionReorderPayloadSchema>;

/**
 * What `admin_question_answers_fit` answers: for each submitted question the project has, by its external id, whether every stored answer still fits the submitted type, choices and bounds.
 */
export const QuestionAnswersFitSchema = /* @__PURE__ */ z.array(
  /* @__PURE__ */ z.strictObject({
    external_id: /* @__PURE__ */ z.string(),
    fits: /* @__PURE__ */ z.boolean()
  })
);

/** The answer-fit verdicts. */
export type QuestionAnswersFit = z.infer<typeof QuestionAnswersFitSchema>;

/** How many rows of one collection an import created and updated. */
const ImportCollectionCountsSchema = /* @__PURE__ */ z.strictObject({
  created: /* @__PURE__ */ z.number().int().nonnegative(),
  updated: /* @__PURE__ */ z.number().int().nonnegative()
});

/**
 * What `admin_import_questions` answers: `bulk_import`'s counts of the rows created and updated in each collection the import named.
 */
export const QuestionImportResultSchema = /* @__PURE__ */ z.strictObject({
  question_categories: /* @__PURE__ */ ImportCollectionCountsSchema.optional(),
  questions: /* @__PURE__ */ ImportCollectionCountsSchema.optional()
});

/** The counts of an import. */
export type QuestionImportResult = z.infer<typeof QuestionImportResultSchema>;
