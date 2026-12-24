import { z } from 'zod';
import {
  InterchangeCategorySchema,
  InterchangeQuestionObjectSchema,
  SUPPORTED_QUESTION_INTERCHANGE_VERSIONS
} from './questionInterchange.schema';
import { isClearToken, QUESTION_INTERCHANGE_CLEAR_TOKEN } from './questionInterchangeClear';
import { isSafePathKey } from './questionInterchangePaths';
import { isPlainObject } from '../utils/isPlainObject';

/**
 * The patch vocabulary of the question import: what one item of an import file says about a stored category or question.
 *
 * A key that is absent leaves the stored value unchanged. The clear token clears a stored value where clearing is offered: an optional top-level key (`short_name`, `info`, `color`, `subtype`, the scope lists, `allow_open`, `required`) and a single locale of a localized value or of a choice label. On a value that cannot be empty (`name` as a whole, `type`, `category`, `category_type`, `external_id`, `draft`, `sort_order`) the token is refused with `clear_required`; inside `custom_data`, `settings` and the choice structure, which are merged and never cleared, with `clear_not_allowed`. Every other present value is checked as the document schemas check it. The merged item is validated by the document schemas, with the per-type preflight, when the import is planned against the stored rows.
 *
 * Every top-level schema construction is marked pure and written without object spreads, so a bundle that imports the package root without using the import leaves the schemas out.
 */

/** The clear token as a value. */
const ClearTokenSchema = /* @__PURE__ */ z.literal(QUESTION_INTERCHANGE_CLEAR_TOKEN);

/** The most items, categories and questions together, one import may carry. */
export const QUESTION_IMPORT_MAX_ITEMS = 5000;

/** The top-level keys whose stored value the clear token removes; `custom_data`, `settings` and `choices` merge and are never cleared, and the other keys cannot be empty. */
export const QUESTION_IMPORT_CLEARABLE_KEYS = [
  'short_name',
  'info',
  'color',
  'subtype',
  'elections',
  'constituencies',
  'election_rounds',
  'entity_type',
  'allow_open',
  'required'
] as const;

/** The notice codes an import parse can answer. */
export const QUESTION_IMPORT_NOTICE_CODES = ['decimalComma', 'unservedLocales', 'scientificId'] as const;

/** The issue code the token answers on a key that takes no clear. */
type ClearRefusal = 'clear_required' | 'clear_not_allowed';

/** A schema that refuses the clear token with the given code before checking any other value with `schema`. */
function refusingClear<TSchema extends z.ZodType>(schema: TSchema, code: ClearRefusal) {
  return z
    .unknown()
    .superRefine((value, ctx) => {
      if (isClearToken(value)) ctx.addIssue({ code: 'custom', params: { code } });
    })
    .pipe(schema);
}

/** A schema that accepts the clear token or a value of `schema`. */
function clearable<TSchema extends z.ZodType>(schema: TSchema) {
  return z.union([ClearTokenSchema, schema]);
}

/** The paths of every string equal to the clear token in a JSON value, relative to it. */
function clearTokenPaths(value: unknown, path: Array<string | number> = []): Array<Array<string | number>> {
  if (isClearToken(value)) return [path];
  if (Array.isArray(value)) return value.flatMap((entry, index) => clearTokenPaths(entry, [...path, index]));
  if (isPlainObject(value))
    return Object.entries(value).flatMap(([key, entry]) => clearTokenPaths(entry, [...path, key]));
  return [];
}

/** The paths of every own `__proto__` key in a value, relative to it, the key included. */
function prototypeKeyPaths(value: unknown, path: Array<string | number> = []): Array<Array<string | number>> {
  if (Array.isArray(value)) return value.flatMap((entry, index) => prototypeKeyPaths(entry, [...path, index]));
  if (!isPlainObject(value)) return [];
  return Object.keys(value).flatMap((key) =>
    key === '__proto__' ? [[...path, key]] : prototypeKeyPaths(value[key], [...path, key])
  );
}

/** A schema that refuses an own `__proto__` key anywhere in its input with `invalid_value` before `schema` builds any object. */
function refusingPrototypeKeys<TSchema extends z.ZodType>(schema: TSchema) {
  return z
    .unknown()
    .superRefine((value, ctx) => {
      for (const path of prototypeKeyPaths(value))
        ctx.addIssue({ code: 'custom', path, params: { code: 'invalid_value' } });
    })
    .pipe(schema);
}

/** Text by locale, each locale a text or the clear token. */
const LocalizedSchema = /* @__PURE__ */ InterchangeQuestionObjectSchema.shape.name.unwrap();

/**
 * A localized value of a patch: text by locale, where a locale holding the clear token clears that locale, or the clear token for the whole value. `name` admits the token per locale only.
 */
const PatchLocalizedSchema = /* @__PURE__ */ clearable(LocalizedSchema);

/** A JSON object that is merged and never cleared: the clear token anywhere in it answers `clear_not_allowed`. */
const MergedObjectSchema = /* @__PURE__ */ mergedObjectSchema();

/** Build {@link MergedObjectSchema}. */
function mergedObjectSchema() {
  const object = InterchangeQuestionObjectSchema.shape.custom_data.unwrap().superRefine((value, ctx) => {
    for (const path of clearTokenPaths(value))
      ctx.addIssue({ code: 'custom', path, params: { code: 'clear_not_allowed' } });
  });
  return refusingClear(object, 'clear_not_allowed');
}

/** The keys a category and a question share, as a patch reads them. */
function sharedPatchShape() {
  const { shape } = InterchangeQuestionObjectSchema;
  return {
    external_id: refusingClear(shape.external_id, 'clear_required'),
    name: refusingClear(LocalizedSchema, 'clear_required').optional(),
    short_name: PatchLocalizedSchema.optional(),
    info: PatchLocalizedSchema.optional(),
    color: clearable(shape.color.unwrap()).optional(),
    sort_order: refusingClear(shape.sort_order.unwrap(), 'clear_required').optional(),
    subtype: clearable(shape.subtype.unwrap()).optional(),
    custom_data: MergedObjectSchema.optional(),
    draft: refusingClear(shape.draft.unwrap(), 'clear_required').optional(),
    elections: clearable(shape.elections.unwrap()).optional(),
    constituencies: clearable(shape.constituencies.unwrap()).optional(),
    election_rounds: clearable(shape.election_rounds.unwrap()).optional(),
    entity_type: clearable(shape.entity_type.unwrap()).optional()
  };
}

/** Build {@link CategoryPatchSchema}. */
function categoryPatchSchema() {
  const shared = sharedPatchShape();
  return refusingPrototypeKeys(
    InterchangeCategorySchema.partial().extend({
      ...shared,
      category_type: refusingClear(InterchangeCategorySchema.shape.category_type.unwrap(), 'clear_required').optional()
    })
  );
}

/** Build {@link QuestionPatchSchema}. */
function questionPatchSchema() {
  const { shape } = InterchangeQuestionObjectSchema;
  const choiceShape = shape.choices.unwrap().element.shape;
  const choice = z.strictObject({
    id: refusingClear(choiceShape.id, 'clear_not_allowed'),
    label: refusingClear(choiceShape.label, 'clear_not_allowed').optional(),
    normalizableValue: refusingClear(choiceShape.normalizableValue.unwrap(), 'clear_not_allowed').optional()
  });
  const shared = sharedPatchShape();
  return refusingPrototypeKeys(
    InterchangeQuestionObjectSchema.partial().extend({
      ...shared,
      type: refusingClear(shape.type, 'clear_required').optional(),
      category: refusingClear(shape.category, 'clear_required').optional(),
      choices: refusingClear(z.array(choice), 'clear_not_allowed').optional(),
      settings: MergedObjectSchema.optional(),
      allow_open: clearable(shape.allow_open.unwrap()).optional(),
      required: clearable(shape.required.unwrap()).optional()
    })
  );
}

/** A category of an import: every key but `external_id` optional, the clear token where a value can be cleared. */
export const CategoryPatchSchema = /* @__PURE__ */ categoryPatchSchema();

/** A question of an import: every key but `external_id` optional, the clear token where a value can be cleared, and choices that may leave out their label, which is then kept. */
export const QuestionPatchSchema = /* @__PURE__ */ questionPatchSchema();

/**
 * Where an item of a patch came from.
 * - `row`: in a table file, the 1-based data row.
 * - `position`: the 0-based index of the item among the file's items of its kind.
 * - `columns`: in a table file, the header text of the column of each key and localized key (`name.fi`) the row set.
 * - `empty`: the present values the file left empty: in a table, the row's empty cells as item keys, `<field>.<locale>` or dotted column text; in JSON, the empty-string locale values as `<field>.<locale>` or `choices.<id>.label.<locale>`.
 */
export const ImportSourceSchema = /* @__PURE__ */ z.strictObject({
  row: /* @__PURE__ */ z.number().int().min(1).optional(),
  position: /* @__PURE__ */ z.number().int().min(0),
  columns: /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.string()),
  empty: /* @__PURE__ */ z.array(/* @__PURE__ */ z.string())
});

/**
 * One value of a dotted table column, as `QuestionTablePathValue` describes it: a choice column carries its choice id, key and (for a label) locale, and a path of exactly those; an object column a non-empty key path. A path key that could reach a prototype answers `invalid_value`, and the clear token outside a choice label `clear_not_allowed`.
 */
export const ImportPathValueSchema = /* @__PURE__ */ z
  .strictObject({
    root: /* @__PURE__ */ z.enum(['choices', 'custom_data', 'settings', 'color']),
    choiceId: /* @__PURE__ */ z.string().optional(),
    key: /* @__PURE__ */ z.enum(['label', 'normalizableValue']).optional(),
    locale: /* @__PURE__ */ z.string().optional(),
    path: /* @__PURE__ */ z.array(/* @__PURE__ */ z.string()),
    value: /* @__PURE__ */ z.json(),
    column: /* @__PURE__ */ z.string()
  })
  .superRefine((entry, ctx) => {
    entry.path.forEach((key, index) => {
      if (!isSafePathKey(key))
        ctx.addIssue({ code: 'custom', path: ['path', index], params: { code: 'invalid_value' } });
    });
    const isLabel = entry.root === 'choices' && entry.key === 'label';
    if (isClearToken(entry.value) && !isLabel)
      ctx.addIssue({ code: 'custom', path: ['value'], params: { code: 'clear_not_allowed' } });
    if (!pathValueIsConsistent(entry)) ctx.addIssue({ code: 'custom', path: [], params: { code: 'invalid_value' } });
  });

/** Whether a dotted value's parts agree with each other and its value has the type its column holds. */
function pathValueIsConsistent({
  root,
  choiceId,
  key,
  locale,
  path,
  value
}: z.infer<typeof ImportPathValueSchema>): boolean {
  if (root !== 'choices') return choiceId === undefined && key === undefined && locale === undefined && path.length > 0;
  if (choiceId === undefined || key === undefined || path[0] !== choiceId || path[1] !== key) return false;
  if (key === 'label')
    return locale !== undefined && path.length === 3 && path[2] === locale && typeof value === 'string';
  return locale === undefined && path.length === 2 && typeof value === 'number';
}

/** A notice of an import parse: `decimalComma` and `unservedLocales` as the table read answers them, and `scientificId` for an external id a spreadsheet turned into scientific notation. */
export const QuestionImportNoticeSchema = /* @__PURE__ */ z.strictObject({
  code: /* @__PURE__ */ z.enum(QUESTION_IMPORT_NOTICE_CODES),
  row: /* @__PURE__ */ z.number().int().min(1).optional(),
  column: /* @__PURE__ */ z.string().optional(),
  params: /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.json())
});

/** The root keys a category's dotted values may not name. */
const QUESTION_ONLY_ROOTS: ReadonlyArray<string> = ['choices', 'settings'];

/** A category item of a posted patch. */
const CategoryEntrySchema = /* @__PURE__ */ z
  .strictObject({
    item: CategoryPatchSchema,
    source: ImportSourceSchema,
    paths: /* @__PURE__ */ z.array(ImportPathValueSchema)
  })
  .superRefine(({ paths }, ctx) => {
    paths.forEach(({ root }, index) => {
      if (QUESTION_ONLY_ROOTS.includes(root))
        ctx.addIssue({
          code: 'custom',
          path: ['paths', index, 'root'],
          params: { code: 'cell_not_allowed_for_kind', kind: 'category' }
        });
    });
  });

/** A question item of a posted patch. */
const QuestionEntrySchema = /* @__PURE__ */ z.strictObject({
  item: QuestionPatchSchema,
  source: ImportSourceSchema,
  paths: /* @__PURE__ */ z.array(ImportPathValueSchema)
});

/** The number of items of a posted patch's two collections, counting only arrays. */
function itemCount(value: unknown): number {
  if (!isPlainObject(value)) return 0;
  const { categories, questions } = value;
  return (Array.isArray(categories) ? categories.length : 0) + (Array.isArray(questions) ? questions.length : 0);
}

/**
 * The patch an import posts to the server: the file's format version, its category and question items in file order with their sources and dotted values, and the notices of the parse. More than {@link QUESTION_IMPORT_MAX_ITEMS} items answer `out_of_range` before any item is read, and an own `__proto__` key anywhere `invalid_value`. The server parses the posted body with this schema, so it accepts exactly what the browser's parse can produce.
 */
export const QuestionImportPatchSchema = /* @__PURE__ */ z
  .unknown()
  .superRefine((value, ctx) => {
    if (itemCount(value) > QUESTION_IMPORT_MAX_ITEMS)
      ctx.addIssue({ code: 'custom', params: { code: 'out_of_range', maximum: QUESTION_IMPORT_MAX_ITEMS } });
  })
  .pipe(
    /* @__PURE__ */ refusingPrototypeKeys(
      /* @__PURE__ */ z.strictObject({
        format_version: /* @__PURE__ */ z.literal(SUPPORTED_QUESTION_INTERCHANGE_VERSIONS),
        categories: /* @__PURE__ */ z.array(CategoryEntrySchema),
        questions: /* @__PURE__ */ z.array(QuestionEntrySchema),
        notices: /* @__PURE__ */ z.array(QuestionImportNoticeSchema)
      })
    )
  );

/** A category item of an import. */
export type CategoryPatch = z.infer<typeof CategoryPatchSchema>;

/** A question item of an import. */
export type QuestionPatch = z.infer<typeof QuestionPatchSchema>;

/** Where an item of an import came from. */
export type ImportSource = z.infer<typeof ImportSourceSchema>;

/** One dotted value of an imported row. */
export type ImportPathValue = z.infer<typeof ImportPathValueSchema>;

/** A notice of an import parse. */
export type QuestionImportNotice = z.infer<typeof QuestionImportNoticeSchema>;

/** The patch an import posts: see {@link QuestionImportPatchSchema}. */
export type QuestionImportPatch = z.infer<typeof QuestionImportPatchSchema>;
