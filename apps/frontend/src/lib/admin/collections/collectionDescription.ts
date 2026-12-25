import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { defineListQuery, pageKey, searchKey, sortKey } from '#lib/admin/utils/listQuery.ts';
import type { GrantPermission, InterchangeCollection, InterchangeField, InterchangeFormat } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { ListQueryOf } from '#lib/admin/utils/listQuery.ts';
import type { CollectionTable, DeletionCount } from '#lib/api/adminWriter.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The description of a collection in the Admin App, from which its list, its editor, its export and its import are made. What a field holds, whether it may be empty and what it refers to is said by the collection of its interchange format; the description adds the words, the columns and the permission.
 */

/** The words of a field, and what its control is told beyond the field's own type. */
export type AdminCollectionField = {
  label: TranslationKey;
  /** A sentence that helps to fill the field. */
  hint?: TranslationKey;
  /** For a text: whether its control has several lines. */
  multiline?: boolean;
  /** For a text: the most characters it takes, in each locale. */
  maxLength?: number;
  /** For a choice or a list of choices: the words of every value. */
  options?: Readonly<Record<string, TranslationKey>>;
  /** What the control of a new row is filled with. */
  initial?: string | number;
  /** What is said when the value is right by itself and contradicts another field. */
  misfit?: TranslationKey;
};

/** The words of a collection. */
export type AdminCollectionTexts = {
  /** The page's title, which names the collection. */
  title: TranslationKey;
  intro?: TranslationKey;
  /** The title of the page a row is created on. */
  newTitle: TranslationKey;
  /** The title of the page a row is edited on; takes `name`. */
  editTitle: TranslationKey;
  /** What the editor says once a row was added; that the row was, when left out. */
  created?: TranslationKey;
  /** The name of a row without one. */
  untitled: TranslationKey;
  /** What deleting a row does. */
  deleteBody: TranslationKey;
  /** What each count of a delete's preview says, taking `count`; a count that is always zero for the collection is left out. */
  deletion: Readonly<Partial<Record<DeletionCount, TranslationKey>>>;
  /** One row's kind, as an import's meta line names it. */
  kind: TranslationKey;
};

/** A field that other tables tell, which is shown and never edited or exchanged. */
export type DerivedCollectionField = AdminCollectionField & { field: InterchangeField };

/** What a collection is described by. */
export type AdminCollectionInput<
  TFormat extends InterchangeFormat,
  TName extends keyof TFormat['collections'],
  TDerived extends string = never
> = {
  format: TFormat;
  /** The collection's name in the format, which is its table. */
  name: TName & CollectionTable;
  /** The start of the page's `data-testid`s, in lower-case ASCII. */
  testId: string;
  /** The permission on the project that reading and editing the collection needs. */
  permission: GrantPermission;
  texts: AdminCollectionTexts;
  /** The words of every field but the external id. */
  fields: Readonly<
    Record<Exclude<keyof TFormat['collections'][TName]['fields'] & string, 'external_id'>, AdminCollectionField>
  >;
  /** The fields of the list's columns, in order; the external id may be one. The first names the row and links to its page. */
  columns: ReadonlyArray<(keyof TFormat['collections'][TName]['fields'] & string) | NoInfer<TDerived>>;
  /** The fields of the editor, in order, the external id apart, which it always shows last. */
  editor: ReadonlyArray<Exclude<keyof TFormat['collections'][TName]['fields'] & string, 'external_id'>>;
  /** The fields whose texts, joined, name a row; the first column when left out. */
  nameFields?: ReadonlyArray<keyof TFormat['collections'][TName]['fields'] & string>;
  /** The fields the editor shows without a control. */
  derived?: Readonly<Record<TDerived, DerivedCollectionField>>;
  /** For a collection of entities. The editor then edits the image and, of a candidate or an organization, the answers to the info questions, and tells whether voters see the entity. */
  entity?: AdminCollectionEntity;
};

/** What a collection of entities is described by besides its fields. */
export type AdminCollectionEntity = {
  type: EntityType;
  imageLabel: TranslationKey;
  /** What an entity that is being added is called. */
  newName: TranslationKey;
};

/** A described collection. */
export type AdminCollection = {
  name: CollectionTable;
  testId: string;
  permission: GrantPermission;
  texts: AdminCollectionTexts;
  /** What the format says of the collection, with the derived fields. */
  interchange: InterchangeCollection;
  fields: Readonly<Record<string, AdminCollectionField>>;
  columns: ReadonlyArray<string>;
  editor: ReadonlyArray<string>;
  /** The fields whose texts, joined, name a row. */
  nameFields: ReadonlyArray<string>;
  /** The fields the editor shows without a control. */
  derived: ReadonlyArray<string>;
  entity?: AdminCollectionEntity;
  /** The columns of the table that the list reads. */
  listColumns: ReadonlyArray<string>;
  /** The columns of the table that the editor reads. */
  rowColumns: ReadonlyArray<string>;
  /** The collections the list and the editor name rows of, each a table with a localized `name`. */
  references: ReadonlyArray<CollectionTable>;
  /** The list's query in the address bar. */
  query: ReturnType<typeof collectionQuery>;
};

/** A list's query. */
export type CollectionQuery = ListQueryOf<{
  q: ReturnType<typeof searchKey>;
  sort: ReturnType<typeof sortKey<string>>;
  page: ReturnType<typeof pageKey>;
}>;

/**
 * Describe a collection. A description that asks for a control or a cell that a field's type has none of, or leaves a value of a choice without words, is a mistake in the code and throws.
 * @param input - See {@link AdminCollectionInput}.
 * @returns The description.
 */
export function defineAdminCollection<
  const TFormat extends InterchangeFormat,
  const TName extends keyof TFormat['collections'] & string,
  const TDerived extends string = never
>({
  format,
  name,
  testId,
  permission,
  texts,
  fields,
  columns,
  editor,
  nameFields = [columns[0] as keyof TFormat['collections'][TName]['fields'] & string],
  derived,
  entity
}: AdminCollectionInput<TFormat, TName, TDerived>): AdminCollection {
  const derivedFields = Object.entries<DerivedCollectionField>(derived ?? {});
  const own: InterchangeCollection = format.collections[name];
  const interchange: InterchangeCollection = {
    ...own,
    fields: { ...own.fields, ...Object.fromEntries(derivedFields.map(([key, { field }]) => [key, field])) }
  };

  function refuse(key: string, reason: string): never {
    throw new Error(`The description of ${name} is wrong: ${key} ${reason}.`);
  }
  for (const key of editor)
    if (!EDITABLE_TYPES.includes(interchange.fields[key].type)) refuse(key, 'has no control in the editor');
  for (const key of columns)
    if (!LISTED_TYPES.includes(interchange.fields[key].type)) refuse(key, 'cannot be shown in the list');
  for (const [key, field] of Object.entries<AdminCollectionField>(fields)) {
    const values = choiceValuesOf(interchange.fields[key]);
    if (values.some((value) => !field.options?.[value])) refuse(key, 'has a value without words');
  }

  const listed = [...new Set<string>([...columns, ...nameFields])].filter((key) => key !== 'external_id');
  const derivedKeys = derivedFields.map(([key]) => key);
  const shown = [...new Set([...listed, ...editor, ...derivedKeys])];
  const entityColumns = entity ? ['image', ...(editsAnswers(entity) ? ['answers'] : [])] : [];
  return {
    name,
    testId,
    permission,
    texts,
    interchange,
    fields: { ...fields, ...derived },
    columns,
    editor,
    nameFields,
    derived: derivedKeys,
    entity,
    listColumns: listed.map((key) => columnOf(interchange, key)),
    rowColumns: [...shown.map((key) => columnOf(interchange, key)), ...entityColumns],
    references: [
      ...new Set(shown.flatMap((key) => interchange.fields[key].reference?.to ?? []))
    ] as Array<CollectionTable>,
    query: collectionQuery(columns)
  };
}

/** The kinds of field the editor has a control for. A JSON value is edited where its meaning is known, or through an import. */
const EDITABLE_TYPES: ReadonlyArray<InterchangeField['type']> = [
  'text',
  'choice',
  'choiceList',
  'boolean',
  'number',
  'date',
  'localized',
  'color',
  'reference',
  'referenceList'
];

/** The kinds of field a list can show in a cell. */
const LISTED_TYPES: ReadonlyArray<InterchangeField['type']> = [
  ...EDITABLE_TYPES.filter((type) => type !== 'color'),
  'externalId'
];

/** Whether the editor shows the answers of an entity: of the types that a question can apply to. */
export function editsAnswers({ type }: AdminCollectionEntity): boolean {
  return (SERVED_ENTITY_TYPES as ReadonlyArray<EntityType>).includes(type);
}

/** The table column a field is stored in: a reference's holds the ids of the rows it names. */
export function columnOf(collection: InterchangeCollection, key: string): string {
  return collection.fields[key].reference?.column ?? key;
}

/** Whether a row must have a value for the field: a stored value that cannot be cleared must be given to begin with. True or false is always given. */
export function isRequired({ clearable, type }: InterchangeField): boolean {
  return !clearable && type !== 'boolean';
}

/** The values of a choice or a list of choices; empty for any other field. */
export function choiceValuesOf({ type, schema }: InterchangeField): ReadonlyArray<string> {
  if (type !== 'choice' && type !== 'choiceList') return [];
  // reason: the field constructors build these two types from `z.enum` and an array of it, optional or not
  let inner = schema as unknown as { unwrap?: () => typeof inner; element?: typeof inner; options?: Array<string> };
  while (!inner.options) inner = inner.element ?? inner.unwrap!();
  return inner.options;
}

/** Declare the query of a list sorted by any of its columns. */
function collectionQuery(columns: ReadonlyArray<string>) {
  return defineListQuery({ q: searchKey(), sort: sortKey(columns), page: pageKey() });
}
