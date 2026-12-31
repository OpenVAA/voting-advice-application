import type { Snippet } from 'svelte';
import type { IconName } from '#lib/components/icon/index.ts';

export type Item = { label: string; icon?: IconName; run: () => void; danger?: boolean; disabled?: boolean; line?: boolean };
/** The choices of a scale question, in order. */
export type Scale = Array<{ label: Record<string, string>; value: number }>;
export type Column<T> = {
  id: string;
  header: string;
  cell: Snippet<[T]>;
  /** What the column is sorted and filtered by. A list is filtered by each of its values, and an empty one is shown as “—”. */
  value: (row: T) => string | number | Array<string>;
  /** The choices of a filter: a list of ticks, or a text to look for. Without it the column only sorts. */
  filter?: 'choice' | 'text';
  /** The words of a value in the filter. */
  words?: (value: string) => string;
  /** Hidden while the table is narrower than this, unless the user has chosen the column. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
  end?: boolean;
  main?: boolean;
  /** A picture: always shown, without sorting, filters or a visible heading. */
  bare?: boolean;
};
export type Group = { id: string; name: string };
export type Bulk = { label: string; icon: IconName; run: (ids: Array<string>) => void; danger?: boolean };
