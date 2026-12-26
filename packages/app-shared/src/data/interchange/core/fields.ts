import { z } from 'zod';
import { clearable, mergedObject, refusingClear } from './patch';

/**
 * The fields a collection of an interchange format is made of, one constructor per kind of field.
 *
 * A field carries everything the format needs to know of it: how a document holds it, what an import may say about it, how a table cell holds it, whether it can be cleared and what it refers to. A field may be left out of a document, and an import removes its stored value with the clear token. {@link kept} makes a field whose stored value an import cannot clear, {@link required} one that every document gives. A JSON object and a list of choices are merged and never cleared.
 *
 * The caller marks each construction at the top level of a module pure, so a bundle that does not use the format leaves it out.
 */

/** What a field holds. */
export type InterchangeFieldType =
  | 'externalId'
  | 'text'
  | 'choice'
  | 'choiceList'
  | 'boolean'
  | 'number'
  | 'date'
  | 'integerList'
  | 'localized'
  | 'color'
  | 'object'
  | 'choices'
  | 'reference'
  | 'referenceList'
  | 'records'
  | 'answers';

/** How a table cell holds a field's value. A `list` cell is read as a JSON list or as texts with a comma, a semicolon or a line break between them. */
export type InterchangeCodec = 'text' | 'boolean' | 'number' | 'list' | 'json';

/** A field of a collection. */
export type InterchangeField<TSchema extends z.ZodType = z.ZodType, TPatch extends z.ZodType = z.ZodType> = {
  /** What the field holds. */
  type: InterchangeFieldType;
  /** The field's value in a document, optional unless the field is required. */
  schema: TSchema;
  /** The field's value in an import, where the clear token may stand for it. Every field but the external id is optional. */
  patch: TPatch;
  /** How a table cell holds the value. A localized field also has one text column per locale. */
  codec: InterchangeCodec;
  /** Whether an import may clear the stored value. */
  clearable: boolean;
  /** For a choice or a list of them, the texts to choose from. */
  values?: ReadonlyArray<string>;
  /** For a reference, the collection it names rows of, and the column that stores the row's id, or the list of ids. */
  reference?: { to: string; column: string };
  /** For the `custom_data` object, the paths of the values that are records keyed by locale. */
  localizedPaths?: ReadonlyArray<ReadonlyArray<string>>;
  /** For a list of records, the fields of one record. A table holds each in a numbered column of its own, such as `nominations.1.election`. */
  members?: Readonly<Record<string, InterchangeField>>;
};

/** Text by locale. */
export type InterchangeLocalizedString = z.infer<typeof LocalizedStringSchema>;

/** A choice of a choice question. */
export type InterchangeChoice = z.infer<typeof ChoiceSchema>;

/**
 * The same field, its stored value refusing the clear token, for a value that cannot be empty.
 * @param field - An optional field.
 */
export function kept<TValue extends z.ZodType>(field: OptionalField<TValue>): KeptField<TValue> {
  return {
    ...field,
    clearable: false,
    patch: refusingClear(field.schema.unwrap() as TValue, 'clear_required').optional()
  };
}

/**
 * The same field, given by every document. An import may leave it out and cannot clear it.
 * @param field - An optional field.
 */
export function required<TValue extends z.ZodType>(
  field: OptionalField<TValue>
): InterchangeField<TValue, z.ZodOptional<ReturnType<typeof refusingClear<TValue>>>> {
  const value = field.schema.unwrap() as TValue;
  return { ...field, clearable: false, schema: value, patch: refusingClear(value, 'clear_required').optional() };
}

/** The row's external id, which every item gives, in a document and in an import. */
export function externalId() {
  return {
    type: 'externalId',
    codec: 'text',
    clearable: false,
    schema: ExternalIdSchema,
    patch: refusingClear(ExternalIdSchema, 'clear_required')
  } as const satisfies InterchangeField;
}

/** A text that is the same in every locale. */
export function text() {
  return optionalField('text', 'text', z.string());
}

/**
 * One of a closed list of texts.
 * @param values - The texts.
 */
export function choice<const TValues extends Readonly<Record<string, string>>>(values: TValues) {
  return { ...optionalField('choice', 'text', z.enum(values)), values: Object.values(values) };
}

/**
 * A list of texts out of a closed list.
 * @param values - The texts.
 */
export function choiceList<const TValues extends Readonly<Record<string, string>>>(values: TValues) {
  return { ...optionalField('choiceList', 'list', z.array(z.enum(values))), values: Object.values(values) };
}

/** True or false. */
export function boolean() {
  return optionalField('boolean', 'boolean', z.boolean());
}

/** A finite number. */
export function number() {
  return optionalField('number', 'number', z.number());
}

/**
 * A whole number.
 * @param options - `min`: the smallest it may be.
 */
export function integer({ min }: { min?: number } = {}) {
  const value = z.number().int();
  return optionalField('number', 'number', min === undefined ? value : value.min(min));
}

/** A calendar date, `YYYY-MM-DD`. */
export function date() {
  return optionalField('date', 'text', z.iso.date());
}

/** A list of whole numbers. */
export function integerList() {
  return optionalField('integerList', 'json', z.array(z.number().int()));
}

/** Text by locale. */
export function localized() {
  return optionalField('localized', 'json', LocalizedStringSchema);
}

/** A colour for the default and the dark theme. */
export function color() {
  return optionalField('color', 'json', ColorSchema);
}

/** A free-form JSON object. An import merges it into the stored one by key and clears nothing in it. */
export function object() {
  return {
    type: 'object',
    codec: 'json',
    clearable: false,
    schema: JsonObjectSchema.optional(),
    patch: mergedObject(JsonObjectSchema).optional()
  } as const satisfies InterchangeField;
}

/**
 * A free-form JSON object, some of whose values are records keyed by locale. The field's key is `custom_data`.
 * @param options - `localizedPaths`: the paths of those values.
 */
export function customData({ localizedPaths }: { localizedPaths: ReadonlyArray<ReadonlyArray<string>> }) {
  return { ...object(), localizedPaths };
}

/** The choices of a choice question. An import merges them into the stored ones by id. The field's key is `choices`. */
export function choices() {
  return {
    type: 'choices',
    codec: 'json',
    clearable: false,
    schema: z.array(ChoiceSchema).optional(),
    patch: refusingClear(z.array(ChoicePatchSchema), 'clear_not_allowed').optional()
  } as const satisfies InterchangeField;
}

/**
 * A reference to one row by its external id.
 * @param to - The collection of the row.
 * @param column - The column that stores the row's id.
 */
export function reference(to: string, column: string) {
  return { ...optionalField('reference', 'text', ReferenceSchema), reference: { to, column } };
}

/**
 * References to rows by their external ids.
 * @param to - The collection of the rows.
 * @param column - The column that stores the rows' ids.
 */
export function referenceList(to: string, column: string) {
  return { ...optionalField('referenceList', 'list', z.array(ReferenceSchema)), reference: { to, column } };
}

/**
 * A list of flat records, such as an entity's nominations. Their references are carried as external ids. The import's own rules resolve those and decide how the records match the stored ones, and clearing is offered for a record's values only.
 * @param members - The fields of a record, each with a scalar value.
 */
export function records<const TMembers extends Readonly<Record<string, InterchangeField>>>(members: TMembers) {
  const entries = Object.entries<InterchangeField>(members);
  type Document = { [K in keyof TMembers]: TMembers[K]['schema'] };
  type Patch = { [K in keyof TMembers]: TMembers[K]['patch'] };
  const schema = z.strictObject(Object.fromEntries(entries.map(([key, member]) => [key, member.schema])) as Document);
  const patch = z.strictObject(Object.fromEntries(entries.map(([key, member]) => [key, member.patch])) as Patch);
  return {
    type: 'records',
    codec: 'json',
    clearable: false,
    schema: z.array(schema).optional(),
    patch: refusingClear(z.array(patch), 'clear_not_allowed').optional(),
    members
  } as const satisfies InterchangeField;
}

/**
 * The answers to questions, by the questions' external ids, each a value with an optional comment. An import gives some of them, clears one with the clear token and leaves the others as they are. A table holds each value in a column `<field>.<question>` and each comment in `<field>.<question>.info.<locale>`; such a value is read as text, whose type only the question tells.
 */
export function answers() {
  const info = z.union([z.string(), LocalizedStringSchema]);
  return {
    type: 'answers',
    codec: 'json',
    clearable: false,
    schema: z.record(z.string(), z.strictObject({ value: z.json(), info: info.optional() })).optional(),
    patch: refusingClear(
      z.record(z.string(), clearable(z.strictObject({ value: z.json().optional(), info: info.optional() }))),
      'clear_not_allowed'
    ).optional()
  } as const satisfies InterchangeField;
}

/** A field a document may leave out and an import may clear. */
type OptionalField<TValue extends z.ZodType> = InterchangeField<
  z.ZodOptional<TValue>,
  z.ZodOptional<ReturnType<typeof clearable<TValue>>>
>;

/** A field whose stored value an import cannot clear. */
type KeptField<TValue extends z.ZodType> = InterchangeField<
  z.ZodOptional<TValue>,
  z.ZodOptional<ReturnType<typeof refusingClear<TValue>>>
>;

/** An optional field holding `value`. */
function optionalField<TValue extends z.ZodType>(
  type: InterchangeFieldType,
  codec: InterchangeCodec,
  value: TValue
): OptionalField<TValue> {
  return { type, codec, clearable: true, schema: value.optional(), patch: clearable(value).optional() };
}

/** An external id: a non-empty string. */
const ExternalIdSchema = /* @__PURE__ */ z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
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

/** One choice of a choice question. The id is a string, as `@openvaa/data` requires; a label is text by locale, or plain text as some stored rows hold it. */
const ChoiceSchema = /* @__PURE__ */ z.strictObject({
  id: /* @__PURE__ */ z.string(),
  label: /* @__PURE__ */ z.union([LocalizedStringSchema, /* @__PURE__ */ z.string()]),
  normalizableValue: /* @__PURE__ */ z.number().optional()
});

/** One choice as an import gives it: a label left out is kept. */
const ChoicePatchSchema = /* @__PURE__ */ (() => {
  const { id, label, normalizableValue } = ChoiceSchema.shape;
  return z.strictObject({
    id: refusingClear(id, 'clear_not_allowed'),
    label: refusingClear(label, 'clear_not_allowed').optional(),
    normalizableValue: refusingClear(normalizableValue.unwrap(), 'clear_not_allowed').optional()
  });
})();

/** A uuid-shaped string, in any letter case. */
const GuidSchema = /* @__PURE__ */ z.guid();

/** A reference to another row by its external id; a uuid-shaped string is refused, since a uuid names a row of one project only. */
const ReferenceSchema = /* @__PURE__ */ z.string().superRefine((value, ctx) => {
  if (value === '') ctx.addIssue({ code: 'custom', params: { code: 'empty_external_id' } });
  else if (GuidSchema.safeParse(value).success) ctx.addIssue({ code: 'custom', params: { code: 'uuid_reference' } });
});
