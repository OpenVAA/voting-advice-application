<!--@component

# Entity filters panel

The filters of a list with the buttons that close and reset them, as the content of the app's drawer.

### Properties

- `filterGroup`: The filters.
- `targets`: The entities the filters are for.
- `numActive`: The number of filters in use.
- `onSet`: Called with the filter the user sets and how, in place of setting it here.
- `onClose`: Called when the user is done.
- `onReset`: Called when the user resets the filters.
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import EntityFilters from './EntityFilters.svelte';
  import type { EntityFiltersPanelProps } from './EntityFiltersPanel.type';

  let { filterGroup, targets, numActive, onSet, onClose, onReset }: EntityFiltersPanelProps = $props();

  const { t } = getComponentContext();
</script>

<div class="p-lg">
  <h2 class="mb-lg text-center">{t('entityFilters.filters')}</h2>
  <EntityFilters {filterGroup} {targets} {onSet} />
  <div class="mt-lg flex w-full flex-col items-center">
    <Button onclick={onClose} text={t('entityFilters.applyAndClose')} variant="main" />
    <Button onclick={onReset} color="warning" disabled={!numActive} text={t('entityFilters.reset')} />
  </div>
</div>
