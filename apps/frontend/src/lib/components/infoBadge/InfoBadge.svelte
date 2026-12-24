<!--
@component Small badge component used to display information next to other components.

### Properties

- `text`: Text to be displayed in the badge.
- Any valid attributes of a `<span>` element

### Usage

```tsx
<InfoBadge text="example" class="-top-4 -left-8" />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { InfoBadgeProps } from './InfoBadge.type';

  let { text, ...restProps }: InfoBadgeProps = $props();
</script>

<span {...concatClass(restProps, 'badge badge-sm badge-warning relative items-center justify-center px-4 font-bold')}
  >{text}</span>
