import {
  CHOICE_QUESTION_TYPE,
  ENTITY_TYPE,
  numberRangeIssues,
  ordinalScaleIssues,
  QUESTION_CATEGORY_TYPE,
  QUESTION_TYPE,
  selectionBoundsIssues,
  selectionBoundsRulesFor
} from '@openvaa/data';
import { z } from 'zod';
import { getCustomDataBounds } from '../customDataBounds';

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

/**
 * Whether a value is a version this module reads.
 * @param value - Any value, e.g. a document's `version`.
 */
export function isSupportedQuestionInterchangeVersion(
  value: unknown
): value is (typeof SUPPORTED_QUESTION_INTERCHANGE_VERSIONS)[number] {
  return (
    typeof value === 'number' && (SUPPORTED_QUESTION_INTERCHANGE_VERSIONS as ReadonlyArray<number>).includes(value)
  );
}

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

/** A uuid-shaped string, in any letter case. */
const GuidSchema = /* @__PURE__ */ z.guid();

/** An external id: a non-empty string. */
const ExternalIdSchema = /* @__PURE__ */ z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
});

/** A reference to another row by its external id; a uuid-shaped string is refused, since a uuid names a row of one project only. */
const ReferenceSchema = /* @__PURE__ */ z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
  else if (GuidSchema.safeParse(value).success) ctx.addIssue({ code: 'custom', params: { code: 'uuid_reference' } });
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
const OptionalEntityTypesSchema = /* @__PURE__ */ z.array(/* @__PURE__ */ z.enum(ENTITY_TYPE)).optional();

/** One choice of a choice question. The id is a string, as `@openvaa/data` requires; a label is text by locale, or plain text as some stored rows hold it. */
const ChoiceSchema = /* @__PURE__ */ z.strictObject({
  id: /* @__PURE__ */ z.string(),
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
  category_type: /* @__PURE__ */ z.enum(QUESTION_CATEGORY_TYPE).optional(),
  draft: OptionalBooleanSchema,
  elections: OptionalReferencesSchema,
  constituencies: OptionalReferencesSchema,
  election_rounds: OptionalElectionRoundsSchema,
  entity_type: OptionalEntityTypesSchema
});

/** A question's keys before the per-type preflight; the import's patch schema is derived from it. */
export const InterchangeQuestionObjectSchema = /* @__PURE__ */ z.strictObject({
  external_id: ExternalIdSchema,
  type: /* @__PURE__ */ z.enum(QUESTION_TYPE),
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

/** A question, with the per-type preflight that refuses what the database's `validate_question_choices` trigger or `@openvaa/data`'s question constructors refuse. */
export const InterchangeQuestionSchema = /* @__PURE__ */ InterchangeQuestionObjectSchema.superRefine(
  (question, ctx) => {
    for (const { code, path, params } of choiceIssues(question)) {
      ctx.addIssue({ code: 'custom', path, params: { code, ...params } });
    }
  }
);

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
 * The per-type preflight of one question. Choices are required on the choice types and refused on the others; there are at least two, their ids are unique and non-blank, and an ordinal choice has a `normalizableValue`, as `validate_question_choices` requires. The value rules of `@openvaa/data` follow: an ordinal question's values, and a number question's `min` and `max` in `custom_data`, must not form an empty range (`zero_value_range`), and the `minSelections` / `maxSelections` bounds in `custom_data` of a multiple-choice or ranking question must pass `selectionBoundsIssues`.
 */
function choiceIssues(question: z.infer<typeof InterchangeQuestionObjectSchema>): Array<ChoiceIssue> {
  const { type, choices } = question;
  const isChoiceType = (Object.values(CHOICE_QUESTION_TYPE) as Array<string>).includes(type);
  if (!isChoiceType) {
    const issues: Array<ChoiceIssue> = [];
    if (choices !== undefined) issues.push({ code: 'choices_not_allowed', path: ['choices'] });
    if (type === QUESTION_TYPE.Number) {
      const { min, max } = getCustomDataBounds(question.custom_data);
      if (numberRangeIssues(min, max).length) issues.push({ code: 'zero_value_range', path: ['custom_data', 'max'] });
    }
    return issues;
  }
  if (choices === undefined) return [{ code: 'choices_required', path: ['choices'] }];

  const issues: Array<ChoiceIssue> = [];
  if (choices.length < 2)
    issues.push({ code: 'too_few_choices', path: ['choices'], params: { count: choices.length } });

  const seen = new Set<string>();
  const values: Array<number> = [];
  choices.forEach(({ id, normalizableValue }, index) => {
    if (seen.has(id)) issues.push({ code: 'duplicate_choice_id', path: ['choices', index, 'id'], params: { id } });
    seen.add(id);
    if (/^\s*$/.test(id)) issues.push({ code: 'blank_choice_id', path: ['choices', index, 'id'] });
    if (type !== QUESTION_TYPE.SingleChoiceOrdinal) return;
    if (normalizableValue === undefined)
      issues.push({ code: 'missing_normalizable_value', path: ['choices', index, 'normalizableValue'] });
    else values.push(normalizableValue);
  });
  if (choices.length >= 2 && values.length === choices.length && ordinalScaleIssues(values).length)
    issues.push({ code: 'zero_value_range', path: ['choices'] });

  if (type === QUESTION_TYPE.PreferenceOrder || type === QUESTION_TYPE.MultipleChoiceCategorical)
    issues.push(...selectionBoundIssues(type, question.custom_data, choices.length));
  return issues;
}

/**
 * The selection-bound findings, each `invalid_selection_bounds` at its key: a set bound that is not a number, and the issues of `selectionBoundsIssues` under the type's `selectionBoundsRulesFor`. An absent or null bound is not checked.
 */
function selectionBoundIssues(
  type: typeof QUESTION_TYPE.PreferenceOrder | typeof QUESTION_TYPE.MultipleChoiceCategorical,
  customData: InterchangeQuestion['custom_data'],
  choiceCount: number
): Array<ChoiceIssue> {
  const keys = { min: 'minSelections', max: 'maxSelections' } as const;
  const bounds = getCustomDataBounds(customData, keys);
  const invalid = new Set(
    selectionBoundsIssues(bounds.min, bounds.max, selectionBoundsRulesFor(type, choiceCount)).map(({ key }) => key)
  );
  if (customData?.[keys.min] != null && bounds.min === undefined) invalid.add(keys.min);
  if (customData?.[keys.max] != null && bounds.max === undefined) invalid.add(keys.max);
  return [keys.min, keys.max].flatMap((key) =>
    invalid.has(key) ? [{ code: 'invalid_selection_bounds', path: ['custom_data', key] }] : []
  );
}
