import { collectionsOf } from './format';
import { mapCustomDataRecords, mapLocalizedValues } from './localizedValues';
import { parseInterchange } from './parse';
import { supportedLocaleCodes } from '../../../settings/supportedLocaleCodes';
import type { InterchangeIssue } from './errors';
import type { InterchangeField } from './fields';
import type { InterchangeCollection, InterchangeDocument, InterchangeFormat } from './format';
import type { StoredUnservedText, UnservedText } from './unservedText';

/**
 * Stored rows as an interchange document, for an export: ids are replaced by the external ids they name.
 */

/** A stored row as the mapper reads it: its id, its external id and the columns of its collection's fields. */
export type StoredInterchangeRow = { id: string; external_id: string | null };

/** The input of {@link interchangeFromStoredRows}. */
export type StoredRowsInput = {
  /** The rows of each collection, under its import key. They must include every row of the format's own collections that a given row refers to. */
  rows: Readonly<Record<string, ReadonlyArray<StoredInterchangeRow>>>;
  /** The external ids of the rows of the other collections that the format refers to, by collection and id. */
  externalIds?: Readonly<Record<string, ReadonlyMap<string, string>>>;
  /** The locales a localized value may name. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
  /**
   * What a stored localized key outside `locales` does: `'refuse'` answers its `invalid_locale` issue, `'drop'` leaves the key out of the document and lists its locale in the result's `unservedLocales`.
   * @defaultValue 'refuse'
   */
  unservedLocales?: 'refuse' | 'drop';
};

/** The answer of {@link interchangeFromStoredRows}: the document with the notices about what it leaves out, or the issues that prevent it. */
export type StoredRowsResult<TDocument> =
  | {
      success: true;
      data: TDocument;
      notices: Array<InterchangeIssue>;
      /** The locales of the stored keys left out under `unservedLocales: 'drop'`, unique and sorted; empty otherwise. */
      unservedLocales: Array<string>;
      /** The text left out of the localized fields, the choice labels and the records of `custom_data` keyed by locale under `unservedLocales: 'drop'`; empty otherwise. */
      unservedText: StoredUnservedText;
    }
  | { success: false; issues: Array<InterchangeIssue> };

/**
 * Map stored rows to an interchange document.
 *
 * A stored null becomes an absent key. The column of a reference becomes the external id of the row it names, a list of ids a list of those; a stored `[]` stays `[]`. Images are not part of a document: a stored image is left out and reported as an `image_omitted` notice at its row's path. A row without an external id answers `missing_external_id`, an id with no external id to map to `unresolved_reference` with the id as `params.id`. The mapped document is then run through {@link parseInterchange}, so the output is canonical and a stored value the format refuses answers that parse's issues.
 *
 * With `unservedLocales: 'drop'`, every key outside the locales is first removed from each localized value, from each choice's label object and from each record of `custom_data` keyed by locale, and the removed locales are reported in `unservedLocales`. The removed text is answered in `unservedText`, so an import can write it back. A localized value left with no key is left out; a choice label left with no key stays an empty object, and a plain-string label is kept as it is. A row refused for any other reason still answers its issue.
 * @param format - The format.
 * @param input - The rows, the external ids they refer to, optionally the locales and what an unserved locale key does.
 * @returns The canonical document with its notices, or the issues that prevent it.
 */
export function interchangeFromStoredRows<TFormat extends InterchangeFormat>(
  format: TFormat,
  { rows, externalIds = {}, locales, unservedLocales = 'refuse' }: StoredRowsInput
): StoredRowsResult<InterchangeDocument<TFormat>> {
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<InterchangeIssue> = [];
  const served = new Set(locales ?? supportedLocaleCodes());
  const dropped = new Set<string>();
  const unservedText: StoredUnservedText = {};
  const lookups = new Map<string, ReadonlyMap<string, string | null>>(Object.entries(externalIds));
  for (const [name, { key }] of collectionsOf(format))
    lookups.set(name, new Map(rows[key].map(({ id, external_id }) => [id, external_id])));

  /** The row without its unserved locale keys, recording their text in `texts`. A choice label left with no key stays an empty object. */
  function servedRow<TRow extends StoredInterchangeRow>(
    collection: InterchangeCollection,
    row: TRow,
    texts: Map<string, UnservedText>
  ): TRow {
    const found: UnservedText = {};
    /** A localized object without its unserved keys, or `undefined` when none is left. */
    function servedValue(
      value: Record<string, unknown>,
      [key, ...position]: Array<string | number>
    ): Record<string, unknown> | undefined {
      const kept: Record<string, unknown> = {};
      const unserved: Record<string, unknown> = {};
      for (const [locale, text] of Object.entries(value)) (served.has(locale) ? kept : unserved)[locale] = text;
      const removed = Object.keys(unserved);
      if (removed.length) {
        for (const locale of removed) dropped.add(locale);
        if (key === 'choices') {
          const { id } = (row as unknown as { choices: Array<{ id: unknown }> }).choices[Number(position[0])];
          found.choiceLabels = { ...found.choiceLabels, [String(id)]: unserved };
        } else if (key === 'custom_data') found.customData = { ...found.customData, [position.join('.')]: unserved };
        else found[key] = unserved;
      }
      if (Object.keys(kept).length) return kept;
      return key === 'choices' ? {} : undefined;
    }
    const result = mapCustomDataRecords(collection, mapLocalizedValues(collection, row, servedValue), servedValue);
    if (row.external_id !== null && Object.keys(found).length) texts.set(row.external_id, found);
    return result;
  }

  /** The external ids a stored reference column names, reporting each id that has none; `undefined` for a row that is given without one. */
  function referenceValue(
    { reference }: InterchangeField & { reference: NonNullable<InterchangeField['reference']> },
    stored: unknown,
    path: Array<string | number>
  ): unknown {
    /** The external id of one id. */
    function externalIdOf(id: unknown, at: Array<string | number>): string | undefined {
      const externalId = typeof id === 'string' ? lookups.get(reference.to)?.get(id) : undefined;
      if (externalId === undefined) issues.push({ code: 'unresolved_reference', path: at, params: { id: String(id) } });
      return externalId ?? undefined;
    }
    return Array.isArray(stored)
      ? stored.map((id: unknown, position) => externalIdOf(id, [...path, position]))
      : typeof stored === 'string'
        ? externalIdOf(stored, path)
        : stored;
  }

  /** A stored row as a document item. */
  function toItem(
    { fields }: InterchangeCollection,
    row: StoredInterchangeRow,
    path: [string, number]
  ): Record<string, unknown> {
    const columns = row as unknown as Record<string, unknown>;
    if (columns.image !== null && columns.image !== undefined) notices.push({ code: 'image_omitted', path });
    if (row.external_id === null) issues.push({ code: 'missing_external_id', path: [...path, 'external_id'] });
    const item: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(fields)) {
      const { reference } = field;
      const stored = columns[reference?.column ?? key];
      if (stored === null || stored === undefined) continue;
      const value = reference ? referenceValue({ ...field, reference }, stored, [...path, key]) : stored;
      if (value !== undefined) item[key] = value;
    }
    return item;
  }

  const document: Record<string, unknown> = { format: format.format, version: format.version };
  for (const [name, collection] of collectionsOf(format)) {
    const texts = new Map<string, UnservedText>();
    unservedText[collection.key] = texts;
    document[name] = rows[collection.key].map((row, index) =>
      toItem(collection, unservedLocales === 'drop' ? servedRow(collection, row, texts) : row, [name, index])
    );
  }

  if (issues.length) return { success: false, issues };
  const parsed = parseInterchange(format, document, { locales });
  return parsed.success
    ? { success: true, data: parsed.data, notices, unservedLocales: [...dropped].sort(), unservedText }
    : parsed;
}
