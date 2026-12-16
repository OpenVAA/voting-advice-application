import { z } from 'zod';
import { getCustomDataBounds } from '../customDataBounds';
import type { EntityType, QuestionCategoryType, QuestionType } from '@openvaa/data';

/**
 * The question interchange format, version 1: one document of question categories and questions that the import, the export and dev-seed share.
 *
 * An item's keys are the column names `bulk_import` reads, minus every column the database owns or that carries a uuid. Every reference — a question's `category`, an item's `elections` and `constituencies` — is a plain external-id string, never a uuid, so a document is portable between projects. Every object is strict at its own level, because strictness does not descend: a key the format does not know is refused rather than dropped. Custom issues carry their interchange code in `params.code` and no message; `issuesFromZod` turns a parse's issues into interchange issues. Locale keys are checked, and empty translations dropped, by `parseQuestionInterchange`, not here.
 *
 * Every top-level schema construction is marked pure and written without object spreads, so a bundle that imports the package root without using the format leaves the schemas out.
 */

/** The value of a document's `format` key. */
export const QUESTION_INTERCHANGE_FORMAT = 'openvaa-questions';

/** The version this module writes. */
export const QUESTION_INTERCHANGE_VERSION = 1;

/** The versions this module reads. */
export const SUPPORTED_QUESTION_INTERCHANGE_VERSIONS = [1] as const;

/** The question types, as the database's `question_type` enum names them. */
export const INTERCHANGE_QUESTION_TYPES = [
  'text',
  'number',
  'boolean',
  'image',
  'date',
  'multipleText',
  'singleChoiceOrdinal',
  'singleChoiceCategorical',
  'multipleChoiceCategorical',
  'preferenceOrder'
] as const;

/** A question type. */
export type InterchangeQuestionType = (typeof INTERCHANGE_QUESTION_TYPES)[number];

/** The question types that hold choices, for which the database requires at least two. */
export const INTERCHANGE_CHOICE_QUESTION_TYPES = [
  'singleChoiceOrdinal',
  'singleChoiceCategorical',
  'multipleChoiceCategorical',
  'preferenceOrder'
] as const satisfies ReadonlyArray<InterchangeQuestionType>;

/** The category types, as the database's `category_type` enum names them. */
export const INTERCHANGE_CATEGORY_TYPES = ['info', 'opinion'] as const;

/** The entity types an `entity_type` list may name, as the database's `entity_type` enum names them. */
export const INTERCHANGE_ENTITY_TYPES = ['candidate', 'organization', 'faction', 'alliance'] as const;

/** Whether two types are the same, in both directions. */
type Equals<TA, TB> = [TA] extends [TB] ? ([TB] extends [TA] ? true : false) : false;

/** The lists equal the data package's types, so a type added to either fails to compile here. */
const listsEqualDataTypes: [
  Equals<InterchangeQuestionType, QuestionType>,
  Equals<(typeof INTERCHANGE_CATEGORY_TYPES)[number], QuestionCategoryType>,
  Equals<(typeof INTERCHANGE_ENTITY_TYPES)[number], EntityType>
] = [true, true, true];
void listsEqualDataTypes;

/**
 * The keys a document refuses with `forbidden_key`: the columns the database owns (`id`, `project_id`, `created_at`, `updated_at`, the last of which also guards concurrent edits), the uuid-bearing columns the format replaces with external-id references (`category_id` by `category`, `election_ids` by `elections`, `constituency_ids` by `constituencies`), and `image`, whose stored paths carry project and row uuids.
 */
export const INTERCHANGE_FORBIDDEN_KEYS = [
  'id',
  'project_id',
  'created_at',
  'updated_at',
  'category_id',
  'election_ids',
  'constituency_ids',
  'image'
] as const;

/** The canonical uuid pattern, in any letter case. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An external id: a non-empty string. */
const ExternalIdSchema = /* @__PURE__ */ z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
});

/** A reference to another row by its external id; a uuid-shaped string is refused, since a uuid names a row of one project only. */
const ReferenceSchema = /* @__PURE__ */ z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
  else if (UUID_PATTERN.test(value)) ctx.addIssue({ code: 'custom', params: { code: 'uuid_reference' } });
});

/** Text by locale. Locales are checked by the parse. */
const LocalizedStringSchema = /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.string());

/** A colour for the default and the dark theme. */
const ColorSchema = /* @__PURE__ */ z.strictObject({
  normal: /* @__PURE__ */ z.string(),
  dark: /* @__PURE__ */ z.string().optional()
});

/** A free-form JSON object, carried as it is. */
const JsonObjectSchema = /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.json());

/** The optional values of the item keys, each shared by every key of its kind. */
const OptionalLocalizedSchema = /* @__PURE__ */ LocalizedStringSchema.optional();
const OptionalColorSchema = /* @__PURE__ */ ColorSchema.optional();
const OptionalFiniteNumberSchema = /* @__PURE__ */ z.number().optional();
const OptionalTextSchema = /* @__PURE__ */ z.string().optional();
const OptionalJsonObjectSchema = /* @__PURE__ */ JsonObjectSchema.optional();
const OptionalBooleanSchema = /* @__PURE__ */ z.boolean().optional();
const OptionalReferencesSchema = /* @__PURE__ */ z.array(ReferenceSchema).optional();
const OptionalElectionRoundsSchema = /* @__PURE__ */ z.array(/* @__PURE__ */ z.number().int()).optional();
const OptionalEntityTypesSchema = /* @__PURE__ */ z.array(/* @__PURE__ */ z.enum(INTERCHANGE_ENTITY_TYPES)).optional();

/** One choice of a choice question. A label is text by locale, or plain text as some stored rows hold it. */
const ChoiceSchema = /* @__PURE__ */ z.strictObject({
  id: /* @__PURE__ */ z.union([/* @__PURE__ */ z.string(), /* @__PURE__ */ z.number()]),
  label: /* @__PURE__ */ z.union([LocalizedStringSchema, /* @__PURE__ */ z.string()]),
  normalizableValue: /* @__PURE__ */ z.number().optional()
});

/** A question category. */
export const InterchangeCategorySchema = /* @__PURE__ */ z.strictObject({
  external_id: ExternalIdSchema,
  name: OptionalLocalizedSchema,
  short_name: OptionalLocalizedSchema,
  info: OptionalLocalizedSchema,
  color: OptionalColorSchema,
  sort_order: OptionalFiniteNumberSchema,
  subtype: OptionalTextSchema,
  custom_data: OptionalJsonObjectSchema,
  category_type: /* @__PURE__ */ z.enum(INTERCHANGE_CATEGORY_TYPES).optional(),
  draft: OptionalBooleanSchema,
  elections: OptionalReferencesSchema,
  constituencies: OptionalReferencesSchema,
  election_rounds: OptionalElectionRoundsSchema,
  entity_type: OptionalEntityTypesSchema
});

/** A question's keys before the per-type preflight; the import's patch schema is derived from it. */
export const QuestionObjectSchema = /* @__PURE__ */ z.strictObject({
  external_id: ExternalIdSchema,
  type: /* @__PURE__ */ z.enum(INTERCHANGE_QUESTION_TYPES),
  category: ReferenceSchema,
  name: OptionalLocalizedSchema,
  short_name: OptionalLocalizedSchema,
  info: OptionalLocalizedSchema,
  color: OptionalColorSchema,
  sort_order: OptionalFiniteNumberSchema,
  subtype: OptionalTextSchema,
  custom_data: OptionalJsonObjectSchema,
  choices: /* @__PURE__ */ z.array(ChoiceSchema).optional(),
  settings: OptionalJsonObjectSchema,
  allow_open: OptionalBooleanSchema,
  required: OptionalBooleanSchema,
  draft: OptionalBooleanSchema,
  elections: OptionalReferencesSchema,
  constituencies: OptionalReferencesSchema,
  election_rounds: OptionalElectionRoundsSchema,
  entity_type: OptionalEntityTypesSchema
});

/** A question, with the per-type preflight that mirrors the database's `validate_question_choices` trigger. */
export const InterchangeQuestionSchema = /* @__PURE__ */ QuestionObjectSchema.superRefine((question, ctx) => {
  for (const { code, path, params } of choiceIssues(question)) {
    ctx.addIssue({ code: 'custom', path, params: { code, ...params } });
  }
});

/**
 * A question interchange document. Both collections are required, so an export writes both even when one is empty.
 */
export const QuestionInterchangeSchema = /* @__PURE__ */ z.strictObject({
  format: /* @__PURE__ */ z.literal(QUESTION_INTERCHANGE_FORMAT),
  version: /* @__PURE__ */ z.literal(SUPPORTED_QUESTION_INTERCHANGE_VERSIONS),
  question_categories: /* @__PURE__ */ z.array(InterchangeCategorySchema),
  questions: /* @__PURE__ */ z.array(InterchangeQuestionSchema)
});

/** A question interchange document. */
export type QuestionInterchange = z.infer<typeof QuestionInterchangeSchema>;

/** A question category of a document. */
export type InterchangeCategory = z.infer<typeof InterchangeCategorySchema>;

/** A question of a document. */
export type InterchangeQuestion = z.infer<typeof InterchangeQuestionSchema>;

/** A choice of a question. */
export type InterchangeChoice = z.infer<typeof ChoiceSchema>;

/** Text by locale. */
export type InterchangeLocalizedString = z.infer<typeof LocalizedStringSchema>;

/** A preflight finding, before it becomes a zod issue. */
type ChoiceIssue = {
  code: string;
  path: Array<string | number>;
  params?: Record<string, string | number>;
};

/**
 * The per-type preflight of one question, mirroring `validate_question_choices`: choices are required on the choice types and refused on the others, there are at least two, their ids are unique as JSON values, a ranking's ids are non-blank strings, an ordinal choice has a `normalizableValue`, and the `minSelections` / `maxSelections` bounds in `custom_data` of a multiple-choice or ranking question are whole numbers within the trigger's limits with the minimum not above the maximum.
 */
function choiceIssues(question: z.infer<typeof QuestionObjectSchema>): Array<ChoiceIssue> {
  const { type, choices } = question;
  const isChoiceType = (INTERCHANGE_CHOICE_QUESTION_TYPES as ReadonlyArray<string>).includes(type);
  if (!isChoiceType) return choices === undefined ? [] : [{ code: 'choices_not_allowed', path: ['choices'] }];
  if (choices === undefined) return [{ code: 'choices_required', path: ['choices'] }];

  const issues: Array<ChoiceIssue> = [];
  if (choices.length < 2)
    issues.push({ code: 'too_few_choices', path: ['choices'], params: { count: choices.length } });

  const seen = new Set<string>();
  choices.forEach(({ id, normalizableValue }, index) => {
    const key = JSON.stringify(id);
    if (seen.has(key))
      issues.push({ code: 'duplicate_choice_id', path: ['choices', index, 'id'], params: { id: String(id) } });
    seen.add(key);
    if (type === 'preferenceOrder' && (typeof id !== 'string' || /^\s*$/.test(id)))
      issues.push({ code: 'blank_choice_id', path: ['choices', index, 'id'] });
    if (type === 'singleChoiceOrdinal' && normalizableValue === undefined)
      issues.push({ code: 'missing_normalizable_value', path: ['choices', index, 'normalizableValue'] });
  });

  if (type === 'preferenceOrder' || type === 'multipleChoiceCategorical')
    issues.push(...selectionBoundIssues(type, question.custom_data, choices.length));
  return issues;
}

/** The bound keys in `custom_data`, with the lowest whole number a multiple-choice question admits for each. */
const SELECTION_BOUNDS = [
  { key: 'minSelections', multipleChoiceLowest: 0 },
  { key: 'maxSelections', multipleChoiceLowest: 1 }
] as const;

/**
 * The selection-bound findings: a ranking's bounds are whole numbers from 1 to the choice count, a multiple-choice question's minimum at least 0 and maximum at least 1 with no ceiling, and in both the minimum is not above the maximum. An absent or null bound is not checked.
 */
function selectionBoundIssues(
  type: 'preferenceOrder' | 'multipleChoiceCategorical',
  customData: InterchangeQuestion['custom_data'],
  choiceCount: number
): Array<ChoiceIssue> {
  const issues: Array<ChoiceIssue> = [];
  const numbers = getCustomDataBounds(customData, { min: 'minSelections', max: 'maxSelections' });
  for (const { key, multipleChoiceLowest } of SELECTION_BOUNDS) {
    const raw = customData?.[key];
    if (raw === undefined || raw === null) continue;
    const value = key === 'minSelections' ? numbers.min : numbers.max;
    const valid =
      value !== undefined &&
      Number.isInteger(value) &&
      (type === 'preferenceOrder' ? value >= 1 && value <= choiceCount : value >= multipleChoiceLowest);
    if (!valid) issues.push({ code: 'invalid_selection_bounds', path: ['custom_data', key] });
  }
  if (!issues.length && numbers.min !== undefined && numbers.max !== undefined && numbers.min > numbers.max)
    issues.push({ code: 'invalid_selection_bounds', path: ['custom_data', 'minSelections'] });
  return issues;
}
