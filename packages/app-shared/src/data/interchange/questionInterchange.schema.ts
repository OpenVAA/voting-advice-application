import { z } from 'zod';
import { getCustomDataBounds } from '../customDataBounds';
import type { EntityType, QuestionCategoryType, QuestionType } from '@openvaa/data';

/**
 * The question interchange format, version 1: one document of question categories and questions that the import, the export and dev-seed share.
 *
 * An item's keys are the column names `bulk_import` reads, minus every column the database owns or that carries a uuid. Every reference — a question's `category`, an item's `elections` and `constituencies` — is a plain external-id string, never a uuid, so a document is portable between projects. Every object is strict at its own level, because strictness does not descend: a key the format does not know is refused rather than dropped. Custom issues carry their interchange code in `params.code` and no message; `issuesFromZod` turns a parse's issues into interchange issues. Locale keys are checked, and empty translations dropped, by `parseQuestionInterchange`, not here.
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
export const INTERCHANGE_CATEGORY_TYPES = ['info', 'opinion', 'default'] as const;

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
const ExternalIdSchema = z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
});

/** A reference to another row by its external id; a uuid-shaped string is refused, since a uuid names a row of one project only. */
const ReferenceSchema = z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
  else if (UUID_PATTERN.test(value)) ctx.addIssue({ code: 'custom', params: { code: 'uuid_reference' } });
});

/** Text by locale. Locales are checked by the parse. */
const LocalizedStringSchema = z.record(z.string(), z.string());

/** A colour for the default and the dark theme. */
const ColorSchema = z.strictObject({ normal: z.string(), dark: z.string().optional() });

/** A free-form JSON object, carried as it is. */
const JsonObjectSchema = z.record(z.string(), z.json());

/** The keys a category and a question share. */
const SharedItemFields = {
  external_id: ExternalIdSchema,
  name: LocalizedStringSchema.optional(),
  short_name: LocalizedStringSchema.optional(),
  info: LocalizedStringSchema.optional(),
  color: ColorSchema.optional(),
  sort_order: z.number().int().optional(),
  subtype: z.string().optional(),
  custom_data: JsonObjectSchema.optional()
};

/** The scope keys a category and a question share. */
const ScopeFields = {
  draft: z.boolean().optional(),
  elections: z.array(ReferenceSchema).optional(),
  constituencies: z.array(ReferenceSchema).optional(),
  election_rounds: z.array(z.number().int()).optional(),
  entity_type: z.array(z.enum(INTERCHANGE_ENTITY_TYPES)).optional()
};

/** One choice of a choice question. A label is text by locale, or plain text as some stored rows hold it. */
const ChoiceSchema = z.strictObject({
  id: z.union([z.string(), z.number()]),
  label: z.union([LocalizedStringSchema, z.string()]),
  normalizableValue: z.number().optional()
});

/** A question category. */
export const InterchangeCategorySchema = z.strictObject({
  ...SharedItemFields,
  category_type: z.enum(INTERCHANGE_CATEGORY_TYPES).optional(),
  ...ScopeFields
});

/** A question's keys, before the per-type preflight. */
const QuestionObjectSchema = z.strictObject({
  external_id: ExternalIdSchema,
  type: z.enum(INTERCHANGE_QUESTION_TYPES),
  category: ReferenceSchema,
  name: SharedItemFields.name,
  short_name: SharedItemFields.short_name,
  info: SharedItemFields.info,
  color: SharedItemFields.color,
  sort_order: SharedItemFields.sort_order,
  subtype: SharedItemFields.subtype,
  custom_data: SharedItemFields.custom_data,
  choices: z.array(ChoiceSchema).optional(),
  settings: JsonObjectSchema.optional(),
  allow_open: z.boolean().optional(),
  required: z.boolean().optional(),
  ...ScopeFields
});

/** A question, with the per-type preflight that mirrors the database's `validate_question_choices` trigger. */
export const InterchangeQuestionSchema = QuestionObjectSchema.superRefine((question, ctx) => {
  for (const { code, path, params } of choiceIssues(question)) {
    ctx.addIssue({ code: 'custom', path, params: { code, ...params } });
  }
});

/**
 * A question interchange document. Both collections are required, so an export writes both even when one is empty.
 */
export const QuestionInterchangeSchema = z.strictObject({
  format: z.literal(QUESTION_INTERCHANGE_FORMAT),
  version: z.literal(SUPPORTED_QUESTION_INTERCHANGE_VERSIONS),
  question_categories: z.array(InterchangeCategorySchema),
  questions: z.array(InterchangeQuestionSchema)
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
