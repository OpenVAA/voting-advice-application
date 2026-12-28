<!--@component

# Field messages

The hint and the error of a field, shown below its control in a flex column with the gap `xs`. The control names them in its `aria-describedby`.

The error is put into an assertive live region that is always rendered, so that it is announced. While it is empty, the region takes back the column's gap.

### Properties

- `id`: the control's id. The hint is rendered as `<id>-hint` and the error as `<id>-error`.
- `hint`: a sentence that helps to fill the field.
- `error`: the field's error.

### Usage

```tsx
<FieldMessages {id} {hint} {error} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import type { FieldMessagesProps } from './FieldMessages.type';

  let { id, hint, error }: FieldMessagesProps = $props();
</script>

{#if hint}
  <p id="{id}-hint" class="small-info">{hint}</p>
{/if}
<div aria-live="assertive" aria-atomic="true" class={error ? undefined : '-mt-xs'}>
  {#if error}
    <p id="{id}-error" class="text-error gap-xs flex items-start text-sm">
      <Icon name="warning" size="sm" aria-hidden="true" />{error}
    </p>
  {/if}
</div>
