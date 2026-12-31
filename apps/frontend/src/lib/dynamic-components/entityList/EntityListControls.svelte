<!--
@component Show filter, sorting (TBA) and search tools for an associated `<EntityList>`. The filters open in the app's drawer.

TODO: Consider moving the tracking events away from the component and just adding callbacks that the consumer can use to trigger tracking events.

### Properties

- `entities`: A list of possibly ranked entities, e.g. candidates or a parties.
- `filterGroup`: The filters applied to the contents.
- `searchProperty`: The property used for the search tool. Default: `'name'`
- `onUpdate`: Callback for when the filters are applied.
- Any valid attributes of a `<div>` element.

### Tracking events

Those of `filtersDrawer`:

- `filters_reset`
- `filters_active` with `count`, the number of currently active filters

### Usage

```tsx
<EntityListControls entities={allParties} bind:output={filteredParties}/>
```
-->

<script lang="ts">
  import { TextPropertyFilter } from '@openvaa/filters';
  import { untrack } from 'svelte';
  import { slide } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { TextEntityFilter } from '#lib/components/entityFilters/text/index.ts';
  import { InfoBadge } from '#lib/components/infoBadge/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import { filtersDrawer } from './filtersDrawer.svelte';
  import type { EntityListControlsProps } from './EntityListControls.type';

  let { entities, filterGroup, searchProperty = 'name', onUpdate, ...restProps }: EntityListControlsProps = $props();

  const ctx = getAppContext();
  const { t } = ctx;
  // locale is a reactive accessor — read via ctx.locale, never destructure.
  const locale = $derived(ctx.locale);
  let filteredContents: EntityListControlsProps['entities'] = $state([]);
  let output: EntityListControlsProps['entities'] = $state([]);
  let numActiveFilters = $state(0);

  // searchFilter depends on searchProperty + locale; recompute reactively (the props are typically stable, but this honors Svelte 5 idioms).
  const searchFilter = $derived(
    searchProperty
      ? new TextPropertyFilter<MaybeWrappedEntityVariant>(
          { property: searchProperty as keyof MaybeWrappedEntityVariant },
          // `ctx.locale` is a bare reactive accessor read through the `$derived` alias above; TextPropertyFilter wants the string.
          locale
        )
      : undefined
  );

  // Wire onChange handlers via $effect so cleanup runs symmetrically and re-attaches if filterGroup / searchFilter ever change.
  $effect(() => {
    filterGroup?.onChange(updateFilters);
    return () => filterGroup?.onChange(updateFilters, false);
  });

  $effect(() => {
    searchFilter?.onChange(updateSearch);
    return () => searchFilter?.onChange(updateSearch, false);
  });

  // Re-run when the `entities` prop reference changes. The body is wrapped in `untrack` so reactive reads inside updateFilters → updateSearch → onUpdate (notably the `onUpdate` callback prop, which the consumer re-creates on every render via inline arrow) do NOT become dependencies of this effect.
  // Without untrack, the inline-arrow identity churn produced an effect_update_depth_exceeded loop on the nominations page.
  $effect(() => {
    void entities;
    untrack(() => updateFilters());
  });

  function updateFilters() {
    filteredContents = filterGroup ? filterGroup.apply(entities) : [...entities];
    numActiveFilters = filterGroup ? filterGroup.filters.filter((f) => f.active).length : 0;
    updateSearch();
  }

  function updateSearch() {
    output = searchFilter ? searchFilter.apply(filteredContents) : [...filteredContents];
    onUpdate(output);
  }

  const filters = filtersDrawer({
    getFilterGroup: () => filterGroup,
    getTargets: () => entities,
    getNumActive: () => numActiveFilters
  });
</script>

<div data-testid="entity-list-controls" {...concatClass(restProps, 'flex flex-col')}>
  <div class="mb-md gap-lg flex flex-row-reverse justify-between">
    {#if searchFilter}
      <TextEntityFilter
        filter={searchFilter}
        label={t('entityList.controls.searchLabel')}
        placeholder={t('entityList.controls.searchPlaceholder')}
        variant="discrete"
        class="grow"
        data-testid="entity-list-search" />
    {/if}
    {#if filterGroup?.filters.length}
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
  {#if entities.length > 0}
    {#if output.length === 0}
      <div
        class="my-lg text-secondary flex flex-col items-center text-center"
        transition:slide={{ duration: DELAY.md }}>
        {filterGroup?.filters.length
          ? t('entityList.controls.noFilterResults')
          : t('entityList.controls.noSearchResults')}
      </div>
    {:else if output.length !== entities.length}
      <div
        class="my-lg text-secondary flex flex-col items-center text-center"
        transition:slide={{ duration: DELAY.md }}>
        {t('entityList.controls.showingNumResults', { numShown: output.length })}
      </div>
    {/if}
  {/if}
</div>
