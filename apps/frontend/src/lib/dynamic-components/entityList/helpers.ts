import type { AppContext } from '#lib/contexts/app/index.ts';

/**
 * Pure helper used inside `EntityListWithControls.svelte`'s `$derived.by`.
 * Applies the active `FilterGroup` (if any) followed by the search filter (if any). Both inputs are optional. Returns a fresh array (never mutates the input).
 *
 * Both `FilterGroup.apply` and the search filter's `apply` are pure `[VERIFIED: packages/filters/src/group/filterGroup.ts:46-52, packages/filters/src/filter/base/filter.ts:92-105]`, which makes this helper safe to call inside a Svelte 5 `$derived` — the compiler will not warn about non-pure reads.
 *
 * Tested in `helpers.test.ts`.
 */
export function computeFiltered<TEntity>(
  entities: ReadonlyArray<TEntity>,
  filterGroup: { apply: <TFn>(targets: Array<TFn>) => Array<TFn> } | undefined,
  searchFilter: { apply: <TFn>(targets: Array<TFn>) => Array<TFn> } | undefined
): Array<TEntity> {
  const afterGroup = filterGroup ? filterGroup.apply([...entities]) : [...entities];
  return searchFilter ? searchFilter.apply(afterGroup) : afterGroup;
}

/**
 * Pure helper for the badge counter on the filter trigger button. Returns the number of currently-active filters in the group, or 0 when no group is provided. Mirrors the original idiom at `EntityListControls.svelte:71` (`filterGroup.filters.filter((f) => f.active).length`).
 */
export function countActiveFilters(filterGroup: { filters: ReadonlyArray<{ active: boolean }> } | undefined): number {
  if (!filterGroup) return 0;
  return filterGroup.filters.filter((f) => f.active).length;
}

/**
 * The message that tells how many of the items the filters and the search leave in a list, to be shown on the page and announced.
 * @param options.numItems - The number of items before filtering.
 * @param options.numShown - The number of items left.
 * @param options.hasFilters - Whether the list has filters besides the search.
 * @returns The message, or `undefined` when all items are shown or there are none.
 */
export function listStatus({
  numItems,
  numShown,
  hasFilters,
  t
}: {
  numItems: number;
  numShown: number;
  hasFilters: boolean;
  t: AppContext['t'];
}): string | undefined {
  if (!numItems || numShown === numItems) return undefined;
  if (numShown) return t('entityList.controls.showingNumResults', { numShown });
  return hasFilters ? t('entityList.controls.noFilterResults') : t('entityList.controls.noSearchResults');
}
