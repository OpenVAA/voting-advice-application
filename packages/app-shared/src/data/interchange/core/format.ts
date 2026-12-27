import { z } from 'zod';
import { refusingPrototypeKeys } from './patch';
import { importPatchSchema } from './patch.schema';
import { tableLayout } from './table/columns';
import type { InterchangeField } from './fields';
import type { TableLayout } from './table/columns';

/**
 * The description of an interchange format: its collections, each described once by its fields, from which the document schema, the import's patch schema, the table form, the export of stored rows and the `bulk_import` items are derived.
 */

/** The fields of a collection by their keys, which are the column names `bulk_import` reads. */
export type InterchangeFields = Readonly<Record<string, InterchangeField>>;

/** The document schemas of the fields, by key. */
type DocumentShape<TFields extends InterchangeFields> = { [K in keyof TFields]: TFields[K]['schema'] };

/** The import schemas of the fields, by key. */
type PatchShape<TFields extends InterchangeFields> = { [K in keyof TFields]: TFields[K]['patch'] };

/** A problem of an item that its fields cannot tell one by one. */
export type InterchangeItemIssue = {
  code: string;
  path: Array<string | number>;
  params?: Record<string, string | number>;
};

/** What a collection is described by. */
export type InterchangeCollectionInput<TFields extends InterchangeFields> = {
  /** The value of the `kind` cell of the collection's rows in a table. */
  kind: string;
  /** The fields, in the order a document writes them. */
  fields: TFields & { external_id: InterchangeField };
  /**
   * The problems of an item whose fields are each valid.
   * @param item - The item, each of its fields valid.
   */
  issues?: (item: z.infer<z.ZodObject<DocumentShape<TFields>, z.core.$strict>>) => ReadonlyArray<InterchangeItemIssue>;
};

/**
 * Describe a collection.
 * @param input - See {@link InterchangeCollectionInput}.
 * @returns The description, with the schemas and the lists derived from its fields.
 */
export function defineInterchangeCollection<const TFields extends InterchangeFields>({
  kind,
  fields,
  issues
}: InterchangeCollectionInput<TFields>) {
  const entries = Object.entries<InterchangeField>(fields);
  const objectSchema = z.strictObject(mapFields(fields, ({ schema }) => schema) as DocumentShape<TFields>);
  const schema = objectSchema.superRefine((item, ctx) => {
    for (const { code, path, params } of issues?.(item as never) ?? [])
      ctx.addIssue({ code: 'custom', path, params: { code, ...params } });
  });
  /** The keys of the fields of the given types. */
  function keysOf(...types: ReadonlyArray<InterchangeField['type']>): ReadonlyArray<string> {
    return entries.filter(([, field]) => types.includes(field.type)).map(([fieldKey]) => fieldKey);
  }
  return {
    kind,
    fields,
    issues: issues as InterchangeCollection['issues'],
    /** An item's keys before `issues`. */
    objectSchema,
    /** An item of a document. */
    schema,
    /** An item of an import. */
    patchSchema: refusingPrototypeKeys(z.strictObject(mapFields(fields, ({ patch }) => patch) as PatchShape<TFields>)),
    /** The keys of the fields whose stored value an import may clear. */
    clearableKeys: entries
      .filter(([, { clearable }]) => clearable)
      .map(([fieldKey]) => fieldKey) as ReadonlyArray<string>,
    /** The keys of the localized fields. */
    localizedKeys: keysOf('localized'),
    /** The keys whose values a table can also hold in dotted columns. */
    pathRoots: keysOf('choices', 'object', 'color'),
    /** The keys of the lists of references. */
    referenceListKeys: keysOf('referenceList'),
    /** The keys of the lists of records. */
    recordKeys: keysOf('records'),
    /** The keys of the answers. */
    answerKeys: keysOf('answers')
  };
}

/** A described collection. */
export type InterchangeCollection = {
  kind: string;
  fields: InterchangeFields;
  /** The problems of an item whose fields are each valid, as {@link InterchangeCollectionInput} gives them. */
  issues?: (item: Readonly<Record<string, unknown>>) => ReadonlyArray<InterchangeItemIssue>;
  schema: z.ZodType;
  objectSchema: z.ZodType;
  patchSchema: z.ZodType;
  clearableKeys: ReadonlyArray<string>;
  localizedKeys: ReadonlyArray<string>;
  pathRoots: ReadonlyArray<string>;
  referenceListKeys: ReadonlyArray<string>;
  recordKeys: ReadonlyArray<string>;
  answerKeys: ReadonlyArray<string>;
};

/** The collections of a format by their names, which are their tables' and their keys in a document and in an import. */
export type InterchangeCollections = Readonly<Record<string, InterchangeCollection>>;

/** What a format is described by. */
export type InterchangeFormatInput<TCollections extends InterchangeCollections, TVersion extends number> = {
  /** The value of a document's `format` key. */
  format: string;
  /** The version an export writes and a read accepts. */
  version: TVersion;
  /** The collections, in the order a document writes them. */
  collections: TCollections;
  /** The order of the table's columns around the localized ones. @defaultValue the text, number and boolean columns before them, the list and JSON columns after them */
  columns?: { leading: ReadonlyArray<string>; trailing: ReadonlyArray<string> };
  /** The links its workbook writes on the rows they name. @defaultValue none */
  sheetLinks?: ReadonlyArray<SheetLink>;
};

/** A list of references that a workbook turns around: instead of each `to` row listing `from` rows in `field`, a `from` row names its `to` rows in `column`. */
export type SheetLink = { from: string; column: string; to: string; field: string };

/** The columns the database owns, which no document carries. An image's stored path carries the ids of its project and its row. */
const DATABASE_KEYS = ['id', 'project_id', 'created_at', 'updated_at', 'image'] as const;

/**
 * Describe a format.
 * @param input - See {@link InterchangeFormatInput}.
 * @returns The description, with the document's and the import's schemas and the table's layout.
 */
export function defineInterchangeFormat<
  const TCollections extends InterchangeCollections,
  const TVersion extends number
>({ format, version, collections, columns, sheetLinks = [] }: InterchangeFormatInput<TCollections, TVersion>) {
  return {
    format,
    version,
    collections,
    /** The keys a document refuses with `forbidden_key`: the database's own and the columns that hold a reference as an id. */
    forbiddenKeys: [
      ...DATABASE_KEYS,
      ...new Set(
        Object.values(collections)
          .flatMap(({ fields }) => Object.values(fields))
          .flatMap((field) => [field, ...Object.values(field.members ?? {})])
          .flatMap(({ reference }) => (reference ? [reference.column] : []))
      )
    ],
    /** A document. Every collection is required, so an export writes each even when it is empty. */
    documentSchema: z.strictObject({
      format: z.literal(format),
      version: z.literal(version),
      ...(Object.fromEntries(Object.entries(collections).map(([name, { schema }]) => [name, z.array(schema)])) as {
        [K in keyof TCollections]: z.ZodArray<TCollections[K]['schema']>;
      })
    }),
    /** An import's posted patch. */
    importSchema: importPatchSchema(collections, version),
    /** The columns of the table form. */
    table: tableLayout(collections, columns),
    sheetLinks
  };
}

/** A described format. */
export type InterchangeFormat<TCollections extends InterchangeCollections = InterchangeCollections> = {
  format: string;
  version: number;
  collections: TCollections;
  forbiddenKeys: ReadonlyArray<string>;
  documentSchema: z.ZodType;
  importSchema: z.ZodType;
  table: TableLayout;
  sheetLinks: ReadonlyArray<SheetLink>;
};

/** An item of a collection in a document. */
export type InterchangeItem<TCollection extends InterchangeCollection> = z.infer<TCollection['schema']>;

/** An item of a collection in an import. */
export type InterchangePatchItem<TCollection extends InterchangeCollection> = z.infer<TCollection['patchSchema']>;

/** A document of a format. */
export type InterchangeDocument<TFormat extends InterchangeFormat> = {
  format: string;
  version: number;
} & { -readonly [K in keyof TFormat['collections']]: Array<InterchangeItem<TFormat['collections'][K]>> };

/** An item as the format's functions read it, whatever its collection. */
export type AnyInterchangeItem = { external_id: string } & Record<string, unknown>;

/** The collections of a format with their names, in document order. */
export function collectionsOf<TCollections extends InterchangeCollections>({
  collections
}: {
  collections: TCollections;
}): Array<[keyof TCollections & string, InterchangeCollection]> {
  return Object.entries(collections) as Array<[keyof TCollections & string, InterchangeCollection]>;
}

/** A record of the fields' keys with one of their properties. */
function mapFields<TValue>(
  fields: InterchangeFields,
  pick: (field: InterchangeField) => TValue
): Record<string, TValue> {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, pick(field)]));
}
