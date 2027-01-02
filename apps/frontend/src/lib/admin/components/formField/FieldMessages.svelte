<!--@component

# Field messages

The hint and the error of a field, shown below its control, aligned with its text. The control names them in its `aria-describedby`.

The error is put into an assertive live region that is always rendered, so that it is announced.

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
  <p id="{id}-hint" class="small-info mx-md mt-6">{hint}</p>
{/if}
<div aria-live="assertive" aria-atomic="true">
  {#if error}
    <p id="{id}-error" class="text-error gap-xs mx-md mt-6 flex items-start text-sm">
      <Icon name="warning" size="sm" aria-hidden="true" />{error}
    </p>
  {/if}
</div>
