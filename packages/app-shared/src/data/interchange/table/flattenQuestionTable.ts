import {
  encodeCell,
  ITEM_COLUMNS,
  LEADING_ITEM_COLUMNS,
  QUESTION_TABLE_LEADING_COLUMNS,
  QUESTION_TABLE_LOCALIZED_FIELDS,
  QUESTION_TABLE_TRAILING_COLUMNS
} from './columns';
import { supportedLocaleCodes } from '../../../settings/supportedLocaleCodes';
import { isPlainObject } from '../../utils/isPlainObject';
import { forEachLocalizedValue } from '../localizedValues';
import { neutraliseCell } from '../questionInterchangeClear';
import { expandObjectPaths } from '../questionInterchangePaths';
import type { QuestionInterchange } from '../questionInterchange.schema';
import type { QuestionTableExpansion, QuestionTableKind, QuestionTableOptions } from './columns';

/**
 * Flatten a question interchange document into the table form.
 *
 * The leading fixed columns come first; then, under `default` and `all`, one column `<field>.<locale>` per localized field and locale, present even where every cell is empty, or under `none` the JSON columns `name`, `short_name` and `info`; then the trailing fixed columns, each followed by its dotted columns. The choice-label columns are the union of every question's choice ids, in first-seen order, one per locale. A choice whose label is plain text, and every choice of a question two of whose ids share a `String()` form, keeps its label and `normalizableValue` in the `choices` cell. Under `all`, an object key the dotted vocabulary cannot name stays in its JSON cell, which is empty when nothing stays there and the object had keys.
 * @param doc - A canonical document, as `parseQuestionInterchange` returns it.
 * @param options - The locales of the localized columns and the expansion.
 * @returns The header row, then one row per category, then one per question.
 */
export function flattenQuestionTable(
  doc: QuestionInterchange,
  options: QuestionTableOptions = {}
): Array<Array<string>> {
  const expansion = options.expansion ?? 'default';
  const items: Array<{ kind: QuestionTableKind; item: Record<string, unknown> }> = [
    ...doc.question_categories.map((item) => ({ kind: 'category' as const, item })),
    ...doc.questions.map((item) => ({ kind: 'question' as const, item }))
  ];
  const locales = flattenLocales(
    items.map(({ item }) => item),
    options.locales
  );
  const localizedColumns =
    expansion === 'none'
      ? []
      : QUESTION_TABLE_LOCALIZED_FIELDS.flatMap((field) => locales.map((locale) => ({ field, locale })));
  const layouts = items.map(({ item }) => itemLayout(item, expansion));
  const dotted = dottedHeader(layouts, locales);
  const header = [
    ...QUESTION_TABLE_LEADING_COLUMNS,
    ...(expansion === 'none'
      ? QUESTION_TABLE_LOCALIZED_FIELDS
      : localizedColumns.map(({ field, locale }) => `${field}.${locale}`)),
    ...QUESTION_TABLE_TRAILING_COLUMNS.flatMap((column) => [column, ...(dotted.get(column) ?? [])])
  ];
  const version = String(doc.version);
  const rows = items.map(({ kind, item }, index) => {
    const { cells, dotted: values } = layouts[index];
    return [
      version,
      kind,
      ...LEADING_ITEM_COLUMNS.map((column) => encodeCell(item[column], ITEM_COLUMNS[column].codec)),
      ...(expansion === 'none'
        ? QUESTION_TABLE_LOCALIZED_FIELDS.map((field) => encodeCell(item[field], 'json'))
        : localizedColumns.map(({ field, locale }) => localizedText(item[field], locale))),
      ...QUESTION_TABLE_TRAILING_COLUMNS.flatMap((column) => [
        cells.has(column) ? (cells.get(column) as string) : encodeCell(item[column], ITEM_COLUMNS[column].codec),
        ...(dotted.get(column) ?? []).map((text) => values.get(text) ?? '')
      ])
    ];
  });
  return [header, ...rows];
}

/** The cells of one item that an expansion writes apart: the replaced JSON cells and the dotted cells by header text, with the dotted columns it needs in order. */
type ItemLayout = {
  cells: Map<string, string>;
  dotted: Map<string, string>;
  choiceColumns: Array<{ id: string; label: boolean; value: boolean }>;
  objectColumns: Array<{ root: 'custom_data' | 'settings' | 'color'; text: string }>;
};

/** The JSON columns whose object keys `all` expands. */
const EXPANDED_OBJECT_ROOTS = ['custom_data', 'settings', 'color'] as const;

/** How one item is written under an expansion. */
function itemLayout(item: Record<string, unknown>, expansion: QuestionTableExpansion): ItemLayout {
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
      const valueApart = expansion === 'all' && choice.normalizableValue !== undefined;
      if (valueApart) layout.dotted.set(`choices.${id}.normalizableValue`, String(choice.normalizableValue));
      else if (choice.normalizableValue !== undefined) kept.normalizableValue = choice.normalizableValue;
      layout.choiceColumns.push({ id, label: labelApart, value: valueApart });
      return kept;
    });
    layout.cells.set('choices', JSON.stringify(cell));
  }
  if (expansion === 'all')
    for (const root of EXPANDED_OBJECT_ROOTS) {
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

/** Whether two choices of a question share the `String()` form of their ids, such as `1` and `"1"`. */
function hasCollidingIds(choices: ReadonlyArray<Record<string, unknown>>): boolean {
  return new Set(choices.map(({ id }) => String(id))).size !== choices.length;
}

/** The dotted columns following each JSON column: the union over items in first-seen order, with one choice-label column per locale. */
function dottedHeader(layouts: ReadonlyArray<ItemLayout>, locales: ReadonlyArray<string>): Map<string, Array<string>> {
  const choiceIds = new Map<string, { label: boolean; value: boolean }>();
  const objects = new Map<string, Set<string>>(EXPANDED_OBJECT_ROOTS.map((root) => [root, new Set()]));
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

/** The locales of the localized columns of a flatten, choice labels included. */
function flattenLocales(
  items: ReadonlyArray<Record<string, unknown>>,
  given: ReadonlyArray<string> | undefined
): Array<string> {
  const present = new Set<string>();
  for (const item of items)
    forEachLocalizedValue(item, (value) => {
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
