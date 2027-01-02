<!--@component

# Required mark

The mark after the label of a required field that is empty. It is hidden from assistive technology, which announces the control's own attribute.

### Usage

```tsx
<label for={id}>{label} {#if required && !value}<RequiredMark />{/if}</label>
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { iconBadgeClass } from '#lib/components/input/shared.ts';
</script>

<span class="text-warning ms-4 inline-flex align-middle" aria-hidden="true" data-testid="required-mark">
  <Icon name="required" size="sm" class={iconBadgeClass} />
</span>
