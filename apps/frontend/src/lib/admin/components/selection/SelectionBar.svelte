<!--@component

# Selection bar

The actions on the selected rows of an Admin App list, after a sentence that says how many are selected. The sentence is not a live region: what shows the bar announces the count from a region that is there before the first row is selected, as the `CollectionList` does. With `onClear` it ends with a button that clears the selection.

Hold the selection with `createRowSelection`, and give the bar to the `CollectionList` as its `bulk` snippet, which shows it while rows are selected.

### Properties

- `label`: the accessible name of the group.
- `count`: the sentence that says how many rows are selected.
- `onClear`: called to clear the selection.
- `testId`: the `data-testid` of the group, with `-count` of the sentence, and with `-clear` of the button.
- `children`: the buttons, and any field they read.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<SelectionBar
  label={t('adminApp.support.bulk.label')}
  count={t('adminApp.support.bulk.selected', { count: selection.rows.length })}
  onClear={selection.clear}>
  <Button type="button" text={t('adminApp.support.bulk.delete')} icon="delete" />
</SelectionBar>
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { SelectionBarProps } from './SelectionBar.type';

  let { label, count, onClear, testId, children, ...restProps }: SelectionBarProps = $props();

  const { t } = getAppContext();
</script>

<div
  {...concatClass(restProps, 'bg-base-300 min-h-60 gap-x-sm ps-md pe-xs flex flex-wrap items-center rounded-lg')}
  role="group"
  aria-label={label}
  data-testid={testId}>
  <p class="m-0 font-bold" data-testid={testId ? `${testId}-count` : undefined}>{count}</p>
  {@render children()}
  {#if onClear}
    <Button
      type="button"
      text={t('adminApp.components.table.clearSelection')}
      class="ms-auto w-auto"
      onclick={onClear}
      data-testid={testId ? `${testId}-clear` : undefined} />
  {/if}
</div>
