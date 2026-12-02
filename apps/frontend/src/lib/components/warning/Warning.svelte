<!--
@component A simple warning component to be used with BasicPage

### Properties

- Any valid attributes of a `div` element.

### Usage

```tsx
<Warning>
  Caveat emptor!
</Warning>
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { WarningProps } from './Warning.type';

  let { children, ...restProps }: WarningProps = $props();
</script>

<div {...concatClass(restProps, 'flex items-start gap-6 text-warning')}>
  <div>
    <Icon name="warning" />
  </div>
  <div class="flex-grow text-left">
    {@render children?.()}
  </div>
</div>
