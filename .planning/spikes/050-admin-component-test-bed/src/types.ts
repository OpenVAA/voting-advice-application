import type { Snippet } from 'svelte';
import type { IconName } from '#lib/components/icon/index.ts';

export type Item = { label: string; icon?: IconName; run: () => void; danger?: boolean; disabled?: boolean; line?: boolean };
export type Column<T> = {
  id: string;
  header: string;
  cell: Snippet<[T]>;
  /** What the column is sorted and filtered by. */
  value: (row: T) => string | number;
  /** The choices of a filter: a list of ticks, or a text to look for. Without it the column only sorts. */
  filter?: 'choice' | 'text';
  /** The words of a value in the filter. */
  words?: (value: string) => string;
  /** Hidden while the table is narrower than this. */
  hideBelow?: 'sm' | 'md' | 'lg';
  end?: boolean;
  main?: boolean;
};
export type Group = { id: string; name: string };
export type Bulk = { label: string; icon: IconName; run: (ids: Array<string>) => void; danger?: boolean };
