import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { FilterGroup, TextFilter } from '@openvaa/filters';
import type { FilterTree } from '#lib/contexts/voter/filters/filterState.svelte.ts';
import type { FilterRules } from '#lib/utils/filterRules.ts';

/**
 * Symbol-keyed Svelte context exposing the active `FilterGroup` for the current (`electionId`, `entityTab`) URL scope (`entityTab` renamed from `entityTypePlural`), plus a `$state` version counter that bridges `FilterGroup.onChange` imperative notifications into `$derived` reactivity. See `filterContext.svelte.ts` for the implementation analog (`dataContext.svelte.ts` lines 33-50).
 *
 * This context is initialized by `initVoterContext()` and accessible either directly via `getFilterContext()` (for the future LLM chat surface) or via `getVoterContext().filterContext` (for the voter-flow UI).
 */
export type FilterContext = {
  /**
   * The currently active `FilterGroup`, scoped by the URL params (`electionId`, `entityTab`). `undefined` when the URL scope is incomplete (e.g. `entityTab` is absent or unrecognized).
   *
   * Reading this getter inside a `$derived` does NOT subscribe to filter-rule mutations — read `version` for that. The reference itself only changes when scope changes (filter state resets per (election, plural) tuple).
   */
  readonly filterGroup: FilterGroup<MaybeWrappedEntityVariant> | undefined;
  /**
   * Version counter for the `$derived` reactivity bridge. Increments whenever the active `FilterGroup` (or any of its filters) emits an `onChange`.
   * Read inside `$derived.by(() => { void fctx.version; ... })` to subscribe to filter-state changes.
   */
  readonly version: number;
  /**
   * The filter of the search over the list on the screen; `undefined` while no list is shown. Set by the list.
   */
  searchFilter: TextFilter<MaybeWrappedEntityVariant> | undefined;
  /**
   * Set a filter of the active group by its id.
   * @param rules - How the filter is set. See `FilterRules`.
   * @returns Whether it was set: `false` when the group has no such filter or the rules are for one of another kind.
   */
  setFilter(id: string, rules: FilterRules): boolean;
  /**
   * Reset all filters in the active `FilterGroup`. Calls `FilterGroup.reset()`, which itself emits `onChange` and bumps the version counter.
   */
  resetFilters(): void;
  /**
   * Add a filter to the active group. Not implemented — the spec is deferred to the future LLM chat integration. Logs a warning when called so any pre-completion consumer hits a visible signal.
   */
  addFilter(spec: unknown): void;
  /**
   * Remove a filter by id. Not implemented (see `addFilter`).
   */
  removeFilter(id: string): void;
};

/**
 * Arguments for `initFilterContext`. The `entityFilters` getter closes over the `FilterTree` built by `filterState()` inside `voterContext`. Filter context does NOT rebuild the tree; it only selects the active `FilterGroup` slice.
 */
export type InitFilterContextArgs = {
  /** Getter returning the current `FilterTree` (rebuilt reactively by `filterState()`). */
  entityFilters: () => FilterTree;
  /**
   * Optional getter returning the singular `EntityType` implied for the current results election. When provided, filterContext resolves its `(electionId, entityType)` scope tuple by reading this getter instead of `page.params.entityTab`. This lets the results route stop force-filling `entityTab` into URLs (which produced a redirect loop). When omitted, filterContext falls back to the legacy URL-derived scope so existing tests + direct entry points keep working.
   */
  currentEntityType?: () => EntityType | undefined;
  /**
   * Optional getter returning the election of the scope. When omitted, the first `electionId` the address names is used.
   */
  currentElectionId?: () => Id | undefined;
};
