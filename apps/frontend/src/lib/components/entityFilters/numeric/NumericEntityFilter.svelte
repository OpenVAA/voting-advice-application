<!--
@component Render a numeric filter for entities.

### Properties

- `filter`: The filter object
- `label`: The name of the filter, read to assistive technology as the name of the group of controls
- `targets`: An array of target entities or rankings
- Any valid attributes of a `<fieldset>` element

### Usage

```tsx
<NumericEntityFilter {filter} label={filter.name} targets={candidates}/>
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { NumericEntityFilterProps } from './NumericEntityFilter.type';

  let { filter, label, targets, ...restProps }: NumericEntityFilterProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Filtering
  ////////////////////////////////////////////////////////////////////

  let min: number = $state(0);
  let max: number = $state(0);
  let includeMissing = $state(true);

  // svelte-warning: accepted — `filter` and `targets` are stable for the component's lifetime, as the entity list remounts it when the filter scope changes, so they are read once at init.
  // svelte-ignore state_referenced_locally
  const range = filter.parseValues(targets);
  updateValues();

  // Update selection when filter values change.
  // svelte-warning: accepted — `filter` is stable for the component's lifetime, so its listener is registered once at init.
  // svelte-ignore state_referenced_locally
  filter.onChange(updateValues);

  // Cleanup
  onDestroy(() => filter.onChange(updateValues, false));

  $effect(() => {
    filter.min = range?.min == null || range.min === min ? undefined : min;
    filter.max = range?.max == null || range.max === max ? undefined : max;
    filter.excludeMissing = !includeMissing;
  });

  ////////////////////////////////////////////////////////////////////
  // Functions
  ////////////////////////////////////////////////////////////////////

  function setMax() {
    if (min > max) min = max;
  }

  function setMin() {
    if (max < min) max = min;
  }

  function updateValues() {
    includeMissing = !filter.excludeMissing;
    if (range.min != null && range.max != null) {
      min = filter.min ?? range.min;
      max = filter.max ?? range.max;
    }
  }
</script>

{#if (range.min != null && range.max != null) || range.missingValues}
  <fieldset {...concatClass(restProps, 'min-w-0')}>
    <legend class="sr-only">{label}</legend>
    {#if range.min != null && range.max != null}
      <label class="label gap-xs !px-0">
        <span class="small-label min-w-[6rem] text-start">{t('entityFilters.numeric.minLabel')}</span>
        <!-- bind: keep — two-way DOM range bind:value={min}; min is $state(0) -->
        <input
          bind:value={min}
          onchange={setMin}
          type="range"
          min={range.min}
          max={range.max}
          class="range"
          data-testid="entity-filter-numeric-min" />
        <span class="w-[5rem] text-end">{min}</span>
      </label>
      <label class="label gap-xs !px-0">
        <span class="small-label min-w-[6rem] text-start">{t('entityFilters.numeric.maxLabel')}</span>
        <!-- bind: keep — two-way DOM range bind:value={max}; max is $state(0) -->
        <input
          bind:value={max}
          onchange={setMax}
          type="range"
          min={range.min}
          max={range.max}
          class="range"
          data-testid="entity-filter-numeric-max" />
        <span class="w-[5rem] text-end">{max}</span>
      </label>
    {/if}
    {#if range.missingValues}
      <label class="label gap-xs !px-0">
        <span class="small-label min-w-[6rem] justify-start text-start">{t('entityFilters.missingValue')}</span>
        <!-- Disable the missing values selection if there are only missing values -->
        <!-- bind: keep — two-way DOM checkbox bind:checked={includeMissing}; includeMissing is $state(true) -->
        <input
          bind:checked={includeMissing}
          type="checkbox"
          class="checkbox"
          disabled={range.min == null || range.max == null} />
      </label>
    {/if}
  </fieldset>
{:else}
  <div class="text-warning w-full text-center">{t('entityFilters.error')}</div>
{/if}
