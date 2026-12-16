import { isPlainObject } from '@openvaa/app-shared';
import type { ImportCommit } from '#lib/admin/questions/import/importPlan.type.ts';

/**
 * The stored question and category text in locales the project does not serve, and its return into a commit's items. The import's snapshot leaves that text out, while the commit replaces a localized column whole, so each update item gets the stored unserved keys of the values it sends back before it is written. Values come only from the stored rows.
 */

/** The localized columns that can hold unserved keys. */
const LOCALIZED_COLUMNS = ['name', 'short_name', 'info'] as const;

/** A localized column of a stored row. */
type LocalizedColumn = (typeof LOCALIZED_COLUMNS)[number];

/** The stored text of one row in locales the project does not serve: by column, and for each choice by its id as a string. */
export type UnservedText = Partial<Record<LocalizedColumn, Record<string, string>>> & {
  choiceLabels?: Record<string, Record<string, string>>;
};

/** The unserved text of the stored categories and questions, by external id; a row without any is absent. */
export type StoredUnservedText = {
  categories: Map<string, UnservedText>;
  questions: Map<string, UnservedText>;
};

/** The stored columns the helpers read; a stored category or question row is assignable to it. */
export type UnservedTextRow = {
  external_id: string | null;
  name: unknown;
  short_name: unknown;
  info: unknown;
  choices?: unknown;
};

/**
 * The stored text in locales outside `locales` of each category and question.
 * @param categories - The stored category rows.
 * @param questions - The stored question rows.
 * @param locales - The locales the project serves.
 * @returns The unserved text by external id, per kind.
 */
export function storedUnservedText(
  categories: ReadonlyArray<UnservedTextRow>,
  questions: ReadonlyArray<UnservedTextRow>,
  locales: ReadonlyArray<string>
): StoredUnservedText {
  const served = new Set(locales);

  /** The unserved keys of a localized value, or `undefined` when there are none. */
  function unservedOf(value: unknown): Record<string, string> | undefined {
    if (!isPlainObject(value)) return undefined;
    const unserved = Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] => !served.has(entry[0]) && typeof entry[1] === 'string'
      )
    );
    return Object.keys(unserved).length ? unserved : undefined;
  }

  /** The unserved text of every row that has some. */
  function byExternalId(rows: ReadonlyArray<UnservedTextRow>): Map<string, UnservedText> {
    const text = new Map<string, UnservedText>();
    for (const row of rows) {
      if (row.external_id === null) continue;
      const found: UnservedText = {};
      for (const column of LOCALIZED_COLUMNS) {
        const unserved = unservedOf(row[column]);
        if (unserved) found[column] = unserved;
      }
      if (Array.isArray(row.choices))
        for (const choice of row.choices) {
          if (!isPlainObject(choice)) continue;
          const unserved = unservedOf(choice.label);
          if (unserved) found.choiceLabels = { ...found.choiceLabels, [String(choice.id)]: unserved };
        }
      if (Object.keys(found).length) text.set(row.external_id, found);
    }
    return text;
  }

  return { categories: byExternalId(categories), questions: byExternalId(questions) };
}

/**
 * The commit's items with the stored unserved text written back into every localized value an update sends: a value sent is extended with the stored unserved keys, a value cleared whole (`null`) becomes those keys alone, and each choice label gets the keys of the stored choice with the same id, a plain-string label becoming an object in `defaultLocale`. An item whose external id has no stored unserved text, such as a create, and a value the item does not send are left as they are. The input is not changed.
 * @param items - The commit's items.
 * @param text - The stored unserved text, from {@link storedUnservedText}.
 * @param defaultLocale - The locale a plain-string choice label is in.
 * @returns New items.
 */
export function withStoredUnservedText(
  items: ImportCommit['items'],
  text: StoredUnservedText,
  defaultLocale: string
): ImportCommit['items'] {
  return {
    question_categories: items.question_categories.map((item) =>
      restored(item, text.categories.get(item.external_id), defaultLocale)
    ),
    questions: items.questions.map((item) => restored(item, text.questions.get(item.external_id), defaultLocale))
  };
}

/** One item with its row's unserved text written back. */
function restored<TItem extends { external_id: string }>(
  item: TItem,
  unserved: UnservedText | undefined,
  defaultLocale: string
): TItem {
  if (!unserved) return item;
  const copy: Record<string, unknown> = { ...item };
  for (const column of LOCALIZED_COLUMNS) {
    const keys = unserved[column];
    if (!keys || !Object.hasOwn(copy, column)) continue;
    const value = copy[column];
    copy[column] = isPlainObject(value) ? { ...value, ...keys } : value === null ? { ...keys } : value;
  }
  const labels = unserved.choiceLabels;
  if (labels && Array.isArray(copy.choices))
    copy.choices = copy.choices.map((choice: unknown) => {
      if (!isPlainObject(choice)) return choice;
      const keys = labels[String(choice.id)];
      if (!keys) return choice;
      const label = choice.label;
      if (isPlainObject(label)) return { ...choice, label: { ...label, ...keys } };
      if (typeof label === 'string') return { ...choice, label: { [defaultLocale]: label, ...keys } };
      return choice;
    });
  return copy as TItem;
}
