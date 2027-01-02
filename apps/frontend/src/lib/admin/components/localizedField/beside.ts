/**
 * The classes that put the languages of a joined field side by side where a container has room for them all, and one below the other where not. They set `--beside`, 1 or 0, which every length that differs is reckoned from. By the number of languages; the container is an ancestor with `@container`.
 */

/**
 * The class of the element that holds the languages.
 * @param count - The number of languages shown.
 * @param hasHeaderRow - Whether they are the columns of a table.
 */
export function besideClass(count: number, hasHeaderRow: boolean): string {
  return `[--beside:0] ${(hasHeaderRow ? COLUMNS : FIELDS)[count] ?? ''}`;
}

/** The class of each language: as wide as the others beside it, or as wide as the container. The lines of neighbours overlap. */
export const BESIDE_CELL_CLASS =
  'relative min-w-0 flex-[1_1_calc((1_-_var(--beside))*100%)] focus-within:z-4 not-first:-mt-[calc((1_-_var(--beside))*1px)] not-first:-ms-[calc(var(--beside)*1px)]';

/** The corners of the field at `index` of `count`: only the outer ones are round. */
export function besideCornerClass(index: number, count: number): string {
  if (count === 1) return '';
  if (index === 0) return `rounded-none ${FIRST_CLASS}`;
  return index === count - 1 ? `rounded-none ${LAST_CLASS}` : 'rounded-none';
}

/** Side by side where each language has 10rem: for the columns of a table. */
const COLUMNS: Readonly<Record<number, string>> = {
  2: '@min-[20rem]:[--beside:1]',
  3: '@min-[30rem]:[--beside:1]',
  4: '@min-[40rem]:[--beside:1]',
  5: '@min-[50rem]:[--beside:1]',
  6: '@min-[60rem]:[--beside:1]',
  7: '@min-[70rem]:[--beside:1]'
};

/** Side by side where each language has 18rem: for a field of its own. */
const FIELDS: Readonly<Record<number, string>> = {
  2: '@min-[36rem]:[--beside:1]',
  3: '@min-[54rem]:[--beside:1]',
  4: '@min-[72rem]:[--beside:1]',
  5: '@min-[90rem]:[--beside:1]'
};

/** The corners of the first and the last language's field. */
const FIRST_CLASS =
  'rounded-ss-lg rounded-se-[calc((1_-_var(--beside))*var(--radius-lg))] rounded-es-[calc(var(--beside)*var(--radius-lg))]';
const LAST_CLASS =
  'rounded-ee-lg rounded-se-[calc(var(--beside)*var(--radius-lg))] rounded-es-[calc((1_-_var(--beside))*var(--radius-lg))]';
