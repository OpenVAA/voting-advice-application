<!--@component

# Field messages

The hint and the error of a field, shown below its control. The control names them in its `aria-describedby`.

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
{#if error}
  <p id="{id}-error" class="text-error gap-xs flex items-start text-sm">
    <Icon name="warning" size="sm" aria-hidden="true" />{error}
  </p>
{/if}
