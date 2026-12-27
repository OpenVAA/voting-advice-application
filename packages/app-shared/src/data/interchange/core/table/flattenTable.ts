import { encodeCell, encodeTextList, itemColumn } from './columns';
import { supportedLocaleCodes } from '../../../../settings/supportedLocaleCodes';
import { isPlainObject } from '../../../utils/isPlainObject';
import { neutraliseCell } from '../clear';
import { collectionsOf } from '../format';
import { forEachLocalizedValue } from '../localizedValues';
import { expandObjectPaths } from '../paths';
import type { AnyInterchangeItem, InterchangeCollection, InterchangeFormat } from '../format';
import type { TableExpansion, TableLayout, TableOptions } from './columns';

/**
 * Flatten an interchange document into the table form.
 *
 * The leading fixed columns come first; then, under `default` and `all`, one column `<field>.<locale>` per localized field and locale, present even where every cell is empty, or under `none` one JSON column per localized field; then the trailing fixed columns, each followed by its dotted columns. A list of records has one column per value of as many records as the longest list, at least as many as `options.records` says or one, and the answers one column per question that has any or that `options.questions` names; the JSON column of either is written only when a cell needs it, such as for a comment that is plain text. The choice-label columns are the union of every item's choice ids, in first-seen order, one per locale. A choice whose label is plain text, and every choice of an item two of whose ids share a `String()` form, keeps its label and `normalizableValue` in the `choices` cell. Under `all`, an object key the dotted vocabulary cannot name stays in its JSON cell, which is empty when nothing stays there and the object had keys.
 * @param format - The format.
 * @param doc - A canonical document, as `parseInterchange` returns it.
 * @param options - The locales of the localized columns and the expansion.
 * @returns The header row, then one row per item, collection by collection.
 */
export function flattenTable(format: InterchangeFormat, doc: object, options: TableOptions = {}): Array<Array<string>> {
  const expansion = options.expansion ?? 'default';
  const { table } = format;
  const collections = doc as Record<string, Array<AnyInterchangeItem>>;
  const items = collectionsOf(format).flatMap(([name, collection]) =>
    collections[name].map((item) => ({ collection, item }))
  );
  const locales = flattenLocales(items, options.locales);
  const localizedColumns =
    expansion === 'none' ? [] : table.localized.flatMap((field) => locales.map((locale) => ({ field, locale })));
  const objectRoots = table.pathRoots.filter((root) => root !== 'choices');
  const layouts = items.map(({ item }) => itemLayout(table, item, objectRoots, expansion));
  const dotted = dottedHeader(layouts, objectRoots, locales, expansion === 'sheet' ? options.choiceIds : undefined);
  if (expansion === 'sheet') emptyToldChoices(items, layouts, options.choiceIds);
  if (expansion !== 'none')
    for (const [field, texts] of memberColumns(table, items, locales, options)) dotted.set(field, texts);
  /** The cell of a trailing column that is not dotted. */
  function trailingCell(index: number, column: string): string {
    const { codec } = itemColumn(table, column);
    const value = items[index].item[column];
    return (
      layouts[index].cells.get(column) ??
      (codec === 'list' && expansion === 'sheet' && Array.isArray(value)
        ? encodeTextList(value.map(String))
        : encodeCell(value, codec))
    );
  }

  /** The trailing columns written, without the JSON column that numbered, per-question or choice columns replace. */
  const trailing = table.trailing.flatMap((column) => {
    const unused =
      expansion !== 'none' &&
      (table.records.has(column) ||
        table.answers.includes(column) ||
        (expansion === 'sheet' && column === 'choices' && !!dotted.get(column)?.length)) &&
      items.every((_, index) => trailingCell(index, column) === '');
    return [...(unused ? [] : [column]), ...(dotted.get(column) ?? [])];
  });
  const header = [
    ...table.leading,
    ...(expansion === 'none' ? table.localized : localizedColumns.map(({ field, locale }) => `${field}.${locale}`)),
    ...trailing
  ];
  const version = String((doc as { version: number }).version);
  const rows = items.map(({ collection, item }, index) => {
    const { dotted: values } = layouts[index];
    return [
      ...table.leading.map((column) =>
        column === 'format_version'
          ? version
          : column === 'kind'
            ? collection.kind
            : encodeCell(item[column], itemColumn(table, column).codec)
      ),
      ...(expansion === 'none'
        ? table.localized.map((field) => encodeCell(item[field], 'json'))
        : localizedColumns.map(({ field, locale }) => localizedText(item[field], locale))),
      ...trailing.map((column) => {
        return table.columns.has(column) ? trailingCell(index, column) : (values.get(column) ?? '');
      })
    ];
  });
  return [header, ...rows];
}

/** The cells of one item that an expansion writes apart: the replaced JSON cells and the dotted cells by header text, with the dotted columns it needs in order. */
type ItemLayout = {
  cells: Map<string, string>;
  dotted: Map<string, string>;
  choiceColumns: Array<{ id: string; label: boolean; value: boolean }>;
  objectColumns: Array<{ root: string; text: string }>;
};

/** How one item is written under an expansion. */
function itemLayout(
  table: TableLayout,
  item: Record<string, unknown>,
  objectRoots: ReadonlyArray<string>,
  expansion: TableExpansion
): ItemLayout {
  const layout: ItemLayout = { cells: new Map(), dotted: new Map(), choiceColumns: [], objectColumns: [] };
  if (expansion === 'none') return layout;
  const choices = item.choices;
  if (Array.isArray(choices) && !hasCollidingIds(choices)) {
    const cell = choices.map((choice: Record<string, unknown>) => {
      const id = String(choice.id);
      const kept: Record<string, unknown> = { id: choice.id };
      const label = choice.label;
      const labelApart = isPlainObject(label) && Object.keys(label).length > 0;
      if (labelApart)
        for (const [locale, text] of Object.entries(label))
          layout.dotted.set(`choices.${id}.label.${locale}`, neutraliseCell(String(text)));
      else if (label !== undefined) kept.label = label;
      const valueApart = (expansion === 'all' || expansion === 'sheet') && choice.normalizableValue !== undefined;
      if (valueApart) layout.dotted.set(`choices.${id}.normalizableValue`, String(choice.normalizableValue));
      else if (choice.normalizableValue !== undefined) kept.normalizableValue = choice.normalizableValue;
      layout.choiceColumns.push({ id, label: labelApart, value: valueApart });
      return kept;
    });
    layout.cells.set('choices', JSON.stringify(cell));
  }
  for (const [field, members] of table.records) {
    layout.cells.set(field, '');
    ((item[field] ?? []) as Array<Record<string, unknown>>).forEach((record, index) => {
      for (const [member, { codec }] of members)
        layout.dotted.set(recordColumn(field, index, member), encodeCell(record[member], codec));
    });
  }
  for (const field of table.answers) {
    const kept: Record<string, unknown> = {};
    for (const [question, { value, info }] of Object.entries((item[field] ?? {}) as Record<string, AnswerCell>)) {
      const column = `${field}.${question}`;
      layout.dotted.set(column, typeof value === 'string' ? neutraliseCell(value) : JSON.stringify(value));
      if (isPlainObject(info))
        for (const [locale, text] of Object.entries(info))
          layout.dotted.set(`${column}.info.${locale}`, neutraliseCell(String(text)));
      else if (info !== undefined) kept[question] = { info };
    }
    layout.cells.set(field, Object.keys(kept).length ? JSON.stringify(kept) : '');
  }
  if (expansion === 'all')
    for (const root of objectRoots) {
      const value = item[root];
      if (!isPlainObject(value)) continue;
      const { leaves, residue } = expandObjectPaths(value);
      for (const [path, leaf] of leaves) {
        const text = `${root}.${path.join('.')}`;
        layout.dotted.set(text, JSON.stringify(leaf));
        layout.objectColumns.push({ root, text });
      }
      layout.cells.set(root, Object.keys(residue).length || !leaves.length ? JSON.stringify(residue) : '');
    }
  return layout;
}

/** Whether two choices of an item share the `String()` form of their ids, such as `1` and `"1"`. */
function hasCollidingIds(choices: ReadonlyArray<Record<string, unknown>>): boolean {
  return new Set(choices.map(({ id }) => String(id))).size !== choices.length;
}

/** The dotted columns following each JSON column: the union over items in first-seen order, with one choice-label column per locale. */
function dottedHeader(
  layouts: ReadonlyArray<ItemLayout>,
  objectRoots: ReadonlyArray<string>,
  locales: ReadonlyArray<string>,
  givenChoices: ReadonlyArray<string> = []
): Map<string, Array<string>> {
  const choiceIds = new Map(givenChoices.map((id) => [id, { label: true, value: true }]));
  const objects = new Map<string, Set<string>>(objectRoots.map((root) => [root, new Set()]));
  for (const layout of layouts) {
    for (const { id, label, value } of layout.choiceColumns) {
      const seen = choiceIds.get(id) ?? { label: false, value: false };
      choiceIds.set(id, { label: seen.label || label, value: seen.value || value });
    }
    for (const { root, text } of layout.objectColumns) objects.get(root)?.add(text);
  }
  const header = new Map<string, Array<string>>([
    [
      'choices',
      [...choiceIds].flatMap(([id, { label, value }]) => [
        ...(label ? locales.map((locale) => `choices.${id}.label.${locale}`) : []),
        ...(value ? [`choices.${id}.normalizableValue`] : [])
      ])
    ]
  ]);
  for (const [root, texts] of objects) header.set(root, [...texts]);
  return header;
}

/** Empty the `choices` cell of each item whose choice columns tell its ids, their order and every label. */
function emptyToldChoices(
  items: ReadonlyArray<{ item: AnyInterchangeItem }>,
  layouts: ReadonlyArray<ItemLayout>,
  givenChoices: ReadonlyArray<string> = []
): void {
  const order = [...new Set([...givenChoices, ...layouts.flatMap((each) => each.choiceColumns.map(({ id }) => id))])];
  layouts.forEach(({ cells, choiceColumns }, index) => {
    const isTold =
      choiceColumns.length > 0 &&
      (items[index].item.choices as Array<unknown>).length === choiceColumns.length &&
      choiceColumns.every(
        ({ id, label }, position) =>
          label && (position === 0 || order.indexOf(choiceColumns[position - 1].id) < order.indexOf(id))
      );
    if (isTold) cells.set('choices', '');
  });
}

/** An answer as a document holds it. */
type AnswerCell = { value: unknown; info?: unknown };

/** The column of a value of a record. */
function recordColumn(field: string, index: number, member: string): string {
  return `${field}.${index + 1}.${member}`;
}

/** The columns of the lists of records and of the answers, by field. */
function memberColumns(
  { records, answers }: TableLayout,
  items: ReadonlyArray<{ item: AnyInterchangeItem }>,
  locales: ReadonlyArray<string>,
  { questions = [], records: least }: Pick<TableOptions, 'questions' | 'records'>
): Map<string, Array<string>> {
  const columns = new Map<string, Array<string>>();
  for (const [field, members] of records) {
    const longest = Math.max(
      least?.[field] ?? 1,
      ...items.map(({ item }) => (item[field] as Array<unknown> | undefined)?.length ?? 0)
    );
    columns.set(
      field,
      Array.from({ length: longest }, (_, index) =>
        [...members.keys()].map((member) => recordColumn(field, index, member))
      ).flat()
    );
  }
  for (const field of answers) {
    const commented = new Map<string, Set<string>>(questions.map((question) => [question, new Set()]));
    for (const { item } of items)
      for (const [question, { info }] of Object.entries((item[field] ?? {}) as Record<string, AnswerCell>)) {
        const own = commented.get(question) ?? new Set();
        commented.set(question, own);
        if (isPlainObject(info)) for (const locale of Object.keys(info)) own.add(locale);
      }
    columns.set(
      field,
      [...commented].flatMap(([question, own]) => [
        `${field}.${question}`,
        ...[...own]
          .sort((a, b) => rank(locales, a) - rank(locales, b))
          .map((locale) => `${field}.${question}.info.${locale}`)
      ])
    );
  }
  return columns;
}

/** The position of a locale in an order, past its end for any other. */
function rank(order: ReadonlyArray<string>, locale: string): number {
  const index = order.indexOf(locale);
  return index < 0 ? order.length : index;
}

/** The locales of the localized columns of a flatten, choice labels included. */
function flattenLocales(
  items: ReadonlyArray<{ collection: InterchangeCollection; item: AnyInterchangeItem }>,
  given: ReadonlyArray<string> | undefined
): Array<string> {
  const present = new Set<string>();
  for (const { collection, item } of items)
    forEachLocalizedValue(collection, item, (value) => {
      for (const locale of Object.keys(value)) present.add(locale);
    });
  const order = given ?? supportedLocaleCodes();
  const rest = [...present].filter((locale) => !order.includes(locale)).sort();
  const leading = given ? [...given] : order.filter((locale) => present.has(locale));
  return [...leading, ...rest];
}

/** The text of one locale of a localized value, or an empty cell. */
function localizedText(value: unknown, locale: string): string {
  if (!isPlainObject(value)) return '';
  const text = value[locale];
  return typeof text === 'string' ? neutraliseCell(text) : '';
}
