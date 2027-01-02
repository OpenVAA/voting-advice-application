<!--
@component Compound component combining search + filter controls with an `EntityList` in a fixed layout. Uses pure `$derived` computations bridged to `FilterGroup.onChange` via the version counter provided by `filterContext` — NOT an `$effect` + `filterGroup.onChange` + `updateFilters` chain, which is circular and breaks.

### Properties

- `entities`: Array of possibly-wrapped entities to display.
- `filterGroup`: optional override for the active `FilterGroup`. When
  omitted, pulls from `filterContext.filterGroup`.
- `searchProperty`: property used by the search filter. @default `'name'`
- `itemsPerPage` / `itemsTolerance` / `scrollIntoView` / `currentId` / `currentAction`: forwarded to the
  nested `<EntityList>`.
- `listId`: The id of the nested `<EntityList>`'s element.
- `onSetFilter` / `onResetFilters` / `onSearch`: Called when the user sets a filter, resets them all or searches the list, in place of doing it here.
- Any valid attributes of a `<div>` element.

### Tracking events

Those of `filtersDrawer`:

- `filters_reset`
- `filters_active` with `count`, the number of currently active filters

### Reactivity bridge

This component reads `fctx.version` inside its `$derived` so that any filter-rule mutation (which fires `FilterGroup.onChange` and bumps `fctx.version` via the `filterContext` `$effect`) re-runs the filter computation. `textSearch` does the same for the search filter, which is local to the component. See `helpers.ts` for the pure `computeFiltered` / `countActiveFilters` functions consumed here.
-->
<script lang="ts" generics="TEntity extends MaybeWrappedEntityVariant = MaybeWrappedEntityVariant">
  import { slide } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { TextEntityFilter } from '#lib/components/entityFilters/text/index.ts';
  import { InfoBadge } from '#lib/components/infoBadge/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getFilterContext } from '#lib/contexts/filter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { textSearch } from '#lib/utils/textSearch.svelte.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import EntityList from './EntityList.svelte';
  import { filtersDrawer } from './filtersDrawer.svelte';
  import { computeFiltered, countActiveFilters, listStatus } from './helpers';
  import type { AnyEntityVariant } from '@openvaa/data';
  import type { FilterGroup } from '@openvaa/filters';
  import type { EntityListWithControlsProps } from './EntityListWithControls.type';

  let {
    entities,
    filterGroup: filterGroupProp,
    searchProperty = 'name',
    itemsPerPage,
    itemsTolerance,
    scrollIntoView,
    currentId,
    currentAction,
    // Extract `data-testid` so it can be forwarded to the inner <EntityList> (the actual cards container) rather than landing on the filter-chrome wrapper below. The outer wrapper keeps its own `entity-list-with-controls` testId; consumers that pass `data-testid` to this component are semantically pointing at the cards list (see results layout's `voter-results-list` anchor), so routing the prop to the cards container is what they actually expect.
    'data-testid': dataTestId,
    listId,
    onSetFilter,
    onResetFilters,
    onSearch,
    ...restProps
  }: EntityListWithControlsProps<TEntity> = $props();

  const ctx = getAppContext();
  const { t } = ctx;
  const fctx = getFilterContext();

  // Active FilterGroup: prop override wins over context (additive contract for off-context use such as tests and the contestant-app migration).
  // The cast to FilterGroup<MaybeWrappedEntityVariant> handles the generic variance gap — FilterGroup<TEntity> is invariant in TEntity, but our consumers (EntityFilters, computeFiltered helper) treat the FilterGroup structurally and only call the contravariant `apply` and `filters` shapes.
  const activeFilterGroup = $derived(
    (filterGroupProp ?? fctx.filterGroup) as FilterGroup<MaybeWrappedEntityVariant> | undefined
  );

  const search = textSearch({
    getLocale: () => ctx.locale,
    getProperty: () => searchProperty as keyof AnyEntityVariant | undefined
  });

  // Whoever holds the filter context, such as a Command, can search the list while it is on the screen.
  $effect(() => {
    const { filter } = search;
    fctx.searchFilter = filter;
    return () => {
      // The list that takes this one's place may have come first.
      if (fctx.searchFilter === filter) fctx.searchFilter = undefined;
    };
  });

  // Pure $derived — no side effects, no $effect, no callback chain.
  // Re-runs on a mutation of the filter group through `fctx.version`, and on one of the search through `search.filter`.
  // The structural casts to `{ apply: ... }` close the generic-variance gap in TextPropertyFilter / FilterGroup whose `apply` is invariant in TEntity; computeFiltered only consumes the contravariant `apply` shape.
  type ApplyFn = { apply: <TFn>(targets: Array<TFn>) => Array<TFn> };
  const filtered = $derived.by(() => {
    void fctx.version; // subscribe to filterGroup mutations via filterContext bridge
    return computeFiltered(
      entities,
      activeFilterGroup as unknown as ApplyFn | undefined,
      search.filter as unknown as ApplyFn | undefined
    );
  });

  // Read fctx.version so this $derived re-runs on filter mutations. Without the subscription, version bumps trigger _filterGroup to re-derive but the returned FilterGroup is identity-equal (same instance, mutated in place), so Svelte 5's chained $derived bails on equality and downstream consumers never see the new active count. Symptom before fix: badge stale at 1 when multiple filters active; reset button shows "disabled" after a reset because numActiveFilters is still cached from before.
  const numActiveFilters = $derived.by(() => {
    void fctx.version;
    return countActiveFilters(activeFilterGroup);
  });

  const status = $derived(
    listStatus({
      numItems: entities.length,
      numShown: filtered.length,
      hasFilters: !!activeFilterGroup?.filters.length,
      t
    })
  );

  ////////////////////////////////////////////////////////////////////
  // The filters' drawer
  ////////////////////////////////////////////////////////////////////

  const filters = filtersDrawer({
    getFilterGroup: () => activeFilterGroup,
    getTargets: () => entities,
    getNumActive: () => numActiveFilters,
    getOnSet: () => onSetFilter && ((filter, rules) => onSetFilter(filter.id ?? '', rules)),
    getOnReset: () => onResetFilters
  });
</script>

<div data-testid="entity-list-with-controls" {...concatClass(restProps, 'flex flex-col')}>
  <div class="mb-md gap-lg flex flex-row-reverse justify-between">
    {#if search.filter}
      <TextEntityFilter
        filter={search.filter}
        label={t('entityList.controls.searchLabel')}
        placeholder={t('entityList.controls.searchPlaceholder')}
        {status}
        variant="discrete"
        onSet={onSearch && (({ text }) => onSearch(text ?? ''))}
        class="grow"
        data-testid="entity-list-search" />
    {/if}
    {#if activeFilterGroup?.filters.length}
      <Button
        onclick={filters.open}
        color={numActiveFilters ? 'warning' : 'primary'}
        icon="filter"
        data-testid="entity-list-filter"
        text={t('entityFilters.filterButtonLabel')}>
        {#snippet badge()}
          {#if numActiveFilters}
            <InfoBadge text={numActiveFilters} />
          {/if}
        {/snippet}
      </Button>
    {/if}
  </div>
  {#if status}
    <div class="my-lg text-secondary flex flex-col items-center text-center" transition:slide={{ duration: DELAY.md }}>
      {status}
    </div>
  {/if}
</div>

<EntityList
  cards={filtered.map((e) => ({ entity: e }))}
  {itemsPerPage}
  {itemsTolerance}
  {scrollIntoView}
  {currentId}
  {currentAction}
  id={listId}
  class="mb-lg"
  data-testid={dataTestId ?? 'entity-list-with-controls-list'} />
