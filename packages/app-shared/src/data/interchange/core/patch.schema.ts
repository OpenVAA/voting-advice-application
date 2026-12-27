import { z } from 'zod';
import { isClearToken } from './clear';
import { refusingPrototypeKeys } from './patch';
import { isSafePathKey } from './paths';
import { isPlainObject } from '../../utils/isPlainObject';
import type { AnyInterchangeItem, InterchangeCollections } from './format';

/**
 * The patch an import posts: what the items of a file say about stored rows, each with where it came from.
 *
 * A key that is absent leaves the stored value unchanged. The clear token clears a stored value where clearing is offered: a clearable field and a single locale of a localized value or of a choice label. On a value that cannot be empty the token is refused with `clear_required`; inside a JSON object and the choice structure, which are merged and never cleared, with `clear_not_allowed`. Every other present value is checked as the document schemas check it. The merged item is validated by the document schemas when the import is planned against the stored rows.
 *
 * Every top-level schema construction is marked pure and written without object spreads, so a bundle that imports the package root without using an import leaves the schemas out.
 */

/** The most items, of all collections together, one import may carry. */
export const IMPORT_MAX_ITEMS = 5000;

/** The notice codes an import parse can answer. */
export const IMPORT_NOTICE_CODES = ['decimalComma', 'unservedLocales', 'scientificId', 'skippedSheets'] as const;

/**
 * Where an item of a patch came from.
 * - `row`: in a table file, the 1-based data row.
 * - `place`: in a workbook, the sheet the item is on and its row there, as the spreadsheet program numbers it.
 * - `position`: the 0-based index of the item among the file's items of its kind.
 * - `columns`: in a table file, the header text of the column of each key and localized key (`name.fi`) the row set.
 * - `empty`: the present values the file left empty: in a table, the row's empty cells as item keys, `<field>.<locale>` or dotted column text; in JSON, the empty-string locale values as `<field>.<locale>` or `choices.<id>.label.<locale>`.
 * - `declared`: in a workbook, the item keys that the sheet's columns state in full, so an empty list of links stands for no links and the choice columns alone may make new choices.
 * - `namedOnly`: set when no row of the file is the item's own and another row links to it, whose place this is. Such an item must already be stored.
 */
export const ImportSourceSchema = /* @__PURE__ */ z.strictObject({
  row: /* @__PURE__ */ z.number().int().min(1).optional(),
  place: /* @__PURE__ */ z
    .strictObject({ sheet: /* @__PURE__ */ z.string(), row: /* @__PURE__ */ z.number().int().min(1) })
    .optional(),
  position: /* @__PURE__ */ z.number().int().min(0),
  columns: /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.string()),
  empty: /* @__PURE__ */ z.array(/* @__PURE__ */ z.string()),
  declared: /* @__PURE__ */ z.array(/* @__PURE__ */ z.string()).optional(),
  namedOnly: /* @__PURE__ */ z.literal(true).optional()
});

/** A notice of an import parse: `decimalComma` and `unservedLocales` as the table read answers them, `scientificId` for an external id a spreadsheet turned into scientific notation, and `skippedSheets` for the sheets of a workbook that hold no collection. */
export const ImportNoticeSchema = /* @__PURE__ */ z.strictObject({
  code: /* @__PURE__ */ z.enum(IMPORT_NOTICE_CODES),
  row: /* @__PURE__ */ z.number().int().min(1).optional(),
  column: /* @__PURE__ */ z.string().optional(),
  params: /* @__PURE__ */ z.record(/* @__PURE__ */ z.string(), /* @__PURE__ */ z.json())
});

/** One dotted value of an imported row. */
export type ImportPathValue = {
  root: string;
  choiceId?: string;
  key?: 'label' | 'normalizableValue';
  locale?: string;
  path: Array<string>;
  value: z.core.util.JSONType;
  column: string;
};

/** Where an item of an import came from. */
export type ImportSource = z.infer<typeof ImportSourceSchema>;

/** A notice of an import parse. */
export type ImportNotice = z.infer<typeof ImportNoticeSchema>;

/** An item of an import with its source and its dotted values. */
export type ImportEntry<TItem = Record<string, unknown>> = {
  item: TItem;
  source: ImportSource;
  paths: Array<ImportPathValue>;
};

/**
 * The schema of one value of a dotted table column, as `InterchangePathValue` describes it: a choice column carries its choice id, key and (for a label) locale, and a path of exactly those; an object column a non-empty key path. A path key that could reach a prototype answers `invalid_value`, and the clear token outside a choice label `clear_not_allowed`.
 * @param collections - The format's collections, whose dotted roots the value may name.
 */
export function importPathValueSchema(collections: InterchangeCollections): z.ZodType<ImportPathValue> {
  return z
    .strictObject({
      root: z.enum([...new Set(Object.values(collections).flatMap(({ pathRoots }) => pathRoots))]),
      choiceId: z.string().optional(),
      key: z.enum(['label', 'normalizableValue']).optional(),
      locale: z.string().optional(),
      path: z.array(z.string()),
      value: z.json(),
      column: z.string()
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
}

/** Whether a dotted value's parts agree with each other and its value has the type its column holds. */
function pathValueIsConsistent({ root, choiceId, key, locale, path, value }: ImportPathValue): boolean {
  if (root !== 'choices') return choiceId === undefined && key === undefined && locale === undefined && path.length > 0;
  if (choiceId === undefined || key === undefined || path[0] !== choiceId || path[1] !== key) return false;
  if (key === 'label')
    return locale !== undefined && path.length === 3 && path[2] === locale && typeof value === 'string';
  return locale === undefined && path.length === 2 && typeof value === 'number';
}

/** The patch of an import: each collection's entries under the collection's name, in file order. */
export type ImportPatch<TCollections extends InterchangeCollections = InterchangeCollections> = {
  format_version: number;
  notices: Array<ImportNotice>;
} & {
  [K in keyof TCollections]: Array<ImportEntry<z.infer<TCollections[K]['patchSchema']>>>;
};

/** A patch of any format, whose items are read under the keys of its collections. */
export type AnyImportPatch = Pick<ImportPatch, 'format_version' | 'notices'>;

/**
 * The entries of a patch under a collection's name, in file order; an empty list when the patch does not have the collection.
 * @param patch - The patch, of any format.
 * @param name - The collection's name.
 */
export function entriesOf(patch: AnyImportPatch, name: string): ReadonlyArray<ImportEntry<AnyInterchangeItem>> {
  const entries = patch as AnyImportPatch & Readonly<Record<string, ReadonlyArray<ImportEntry<AnyInterchangeItem>>>>;
  return Object.hasOwn(entries, name) ? entries[name] : [];
}

/**
 * The schema of the patch an import posts to the server: the file's format version, its items in file order with their sources and dotted values, and the notices of the parse. More than {@link IMPORT_MAX_ITEMS} items answer `out_of_range` before any item is read, and an own `__proto__` key anywhere `invalid_value`. The server parses the posted body with it, so it accepts exactly what the browser's parse can produce.
 * @param collections - The format's collections.
 * @param version - The format's version.
 */
export function importPatchSchema<TCollections extends InterchangeCollections>(
  collections: TCollections,
  version: number
): z.ZodType<ImportPatch<TCollections>> {
  const all = Object.entries(collections);
  const pathSchema = importPathValueSchema(collections);
  const entries = Object.fromEntries(
    all.map(([name, { kind, patchSchema, pathRoots }]) => [
      name,
      z.array(
        z
          .strictObject({ item: patchSchema, source: ImportSourceSchema, paths: z.array(pathSchema) })
          .superRefine(({ paths }, ctx) => {
            paths.forEach(({ root }, index) => {
              if (!pathRoots.includes(root))
                ctx.addIssue({
                  code: 'custom',
                  path: ['paths', index, 'root'],
                  params: { code: 'cell_not_allowed_for_kind', kind }
                });
            });
          })
      )
    ])
  );
  return z
    .unknown()
    .superRefine((value, ctx) => {
      if (!isPlainObject(value)) return;
      const count = all.reduce((sum, [name]) => sum + (Array.isArray(value[name]) ? value[name].length : 0), 0);
      if (count > IMPORT_MAX_ITEMS)
        ctx.addIssue({ code: 'custom', params: { code: 'out_of_range', maximum: IMPORT_MAX_ITEMS } });
    })
    .pipe(
      refusingPrototypeKeys(
        z.strictObject({ format_version: z.literal(version), ...entries, notices: z.array(ImportNoticeSchema) })
      )
    ) as unknown as z.ZodType<ImportPatch<TCollections>>;
}
