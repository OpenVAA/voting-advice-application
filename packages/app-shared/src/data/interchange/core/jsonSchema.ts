import { z } from 'zod';
import { collectionsOf } from './format';
import type { InterchangeField, InterchangeFieldType } from './fields';
import type { InterchangeFormat } from './format';

/**
 * An interchange format as a JSON Schema, for a program that writes a file of the format without this package.
 */

/** A JSON Schema object. */
export type JsonSchema = z.core.JSONSchema.JSONSchema;

/** What a field of a type holds, where its schema does not say it. */
const DESCRIPTIONS: Readonly<Partial<Record<InterchangeFieldType, string>>> = {
  externalId: 'The id of the row, chosen by whoever writes the file, unique in its collection and never changed.',
  localized: 'Text by language code, e.g. {"en": "Yes", "fi": "Kyllä"}.',
  date: 'YYYY-MM-DD.',
  color: 'CSS colours for the light and the dark theme.',
  choices: 'The choices of a choice question, in order. An ordinal question needs a normalizableValue on each.',
  answers: 'The answers by the external_id of the question.'
};

/**
 * The JSON Schema of a format's document, each field described and each reference naming the collection it refers to.
 *
 * A collection may be left out, as an import allows. The rest describes complete rows; a row that changes a stored one may give only its `external_id` and what changes. What concerns several values at once, such as a reference to a row that does not exist, only the import checks.
 * @param format - The format.
 */
export function interchangeJsonSchema(format: InterchangeFormat): JsonSchema {
  const { $defs: _anyJson, ...document } = simplified(
    z.toJSONSchema(format.documentSchema, { io: 'input' })
  ) as JsonSchema;
  for (const [name, { fields }] of collectionsOf(format))
    describe((document.properties![name] as JsonSchema).items as JsonSchema, fields);
  return { ...document, required: ['format', 'version'] };
}

/** Write what each field holds into the schema of an object that has the fields. */
function describe(schema: JsonSchema, fields: Readonly<Record<string, InterchangeField>>): void {
  for (const [key, { type, reference, members }] of Object.entries(fields)) {
    const field = schema.properties![key] as JsonSchema;
    const description = reference
      ? `${type === 'referenceList' ? 'External ids of rows' : 'The external_id of a row'} of ${reference.to}.`
      : DESCRIPTIONS[type];
    if (description) field.description = description;
    if (members) describe(field.items as JsonSchema, members);
  }
}

/** A schema without what a reader gains nothing from: the bounds of safe integers, the pattern beside a format, and the definition of any JSON value. */
function simplified(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(simplified);
  if (typeof node !== 'object' || node === null) return node;
  if ('$ref' in node) return {};
  return Object.fromEntries(
    Object.entries(node)
      .filter(
        ([key, value]) =>
          Math.abs(Number(value)) !== Number.MAX_SAFE_INTEGER && !(key === 'pattern' && 'format' in node)
      )
      .map(([key, value]) => [key, simplified(value)])
  );
}
