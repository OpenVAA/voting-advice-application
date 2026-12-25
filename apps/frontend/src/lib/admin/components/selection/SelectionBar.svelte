<!--@component

# Selection bar

The actions on the selected rows of an Admin App list, after a sentence that says how many are selected. A change of the count is announced politely.

Hold the selection with `createRowSelection`, and give the bar to the `CollectionList` as its `bulk` snippet.

### Properties

- `label`: the accessible name of the group.
- `count`: the sentence that says how many rows are selected.
- `countId`: the id of that sentence, for the `disabledReasonId` of the buttons that need a selection.
- `testId`: the `data-testid` of the group, and with `-count` of the sentence.
- `children`: the buttons, and any field they read.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<SelectionBar
  label={t('adminApp.support.bulk.label')}
  count={t('adminApp.support.bulk.selected', { count: selection.rows.length })}
  countId="support-count">
  <Button type="button" text={t('adminApp.support.bulk.delete')} disabled={!selection.rows.length} disabledReasonId="support-count" />
</SelectionBar>
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { SelectionBarProps } from './SelectionBar.type';

  let { label, count, countId, testId, children, ...restProps }: SelectionBarProps = $props();
</script>

<div
  {...concatClass(restProps, 'gap-sm flex flex-wrap items-center')}
  role="group"
  aria-label={label}
  data-testid={testId}>
  <p id={countId} aria-live="polite" class="me-auto" data-testid={testId ? `${testId}-count` : undefined}>{count}</p>
  {@render children()}
</div>
