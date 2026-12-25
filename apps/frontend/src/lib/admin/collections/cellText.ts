import { translate } from '#lib/i18n/index.ts';
import { columnOf } from './collectionDescription';
import type { LocalizedString } from '@openvaa/app-shared';
import type { CollectionRow } from '#lib/api/adminWriter.ts';
import type { TranslationKey } from '#types/index.ts';
import type { AdminCollection } from './collectionDescription';

/** The names of the rows a collection refers to, by their collection and id. */
export type ReferenceNames = Readonly<Record<string, Readonly<Record<string, LocalizedString | null>>>>;

/** What a value is written with. */
export type CellContext = {
  t: (key: TranslationKey) => string;
  /** The UI locale. */
  locale: string;
  names: ReferenceNames;
};

/**
 * A stored value in words, as the list shows it and is sorted by.
 * @param collection - The collection.
 * @param row - The row.
 * @param key - The field.
 * @param context - See {@link CellContext}.
 * @returns The text; empty for a value that is not set. A referenced row without a name is written as its id.
 */
export function cellText(
  collection: AdminCollection,
  row: CollectionRow,
  key: string,
  { t, locale, names }: CellContext
): string {
  const { type, reference } = collection.interchange.fields[key];
  const value = row[columnOf(collection.interchange, key)];
  if (value === null || value === undefined) return '';

  function wordOf(option: unknown): string {
    const label = collection.fields[key].options?.[String(option)];
    return label ? t(label) : String(option);
  }
  function nameOf(id: unknown): string {
    return translate(names[reference!.to]?.[String(id)], locale) || String(id);
  }
  function listOf(words: Array<string>): string {
    return new Intl.ListFormat(locale, { style: 'short', type: 'unit' }).format(words);
  }

  switch (type) {
    case 'localized':
      return translate(value as LocalizedString, locale);
    case 'boolean':
      return t(value ? 'adminApp.collections.editor.yes' : 'adminApp.collections.editor.no');
    case 'number':
      return new Intl.NumberFormat(locale).format(Number(value));
    case 'date':
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(`${String(value)}T00:00:00Z`)
      );
    case 'choice':
      return wordOf(value);
    case 'choiceList':
      return listOf((value as Array<unknown>).map(wordOf));
    case 'reference':
      return nameOf(value);
    case 'referenceList':
      return listOf((value as Array<unknown>).map(nameOf));
    default:
      return String(value);
  }
}

/**
 * The name of a row in the UI locale.
 * @returns The texts of the fields that name it, or the collection's words for a row without a name.
 */
export function rowName(collection: AdminCollection, row: CollectionRow, context: CellContext): string {
  const name = collection.nameFields.map((key) => cellText(collection, row, key, context)).join(' ');
  return name.trim() || context.t(collection.texts.untitled);
}
