<!--
@component A box that scrolls sideways when its content is wider than it.

### Properties

- `label`: The name of the region the box becomes while it scrolls.
- `children`: The content.
- Any valid attributes of a `<div>` element

### Accessibility

- While the content is wider than the box, the box is a named region in the tab order, so that it can be scrolled with the keyboard.

### Usage

```tsx
<SidewaysScroll label={caption}><table>…</table></SidewaysScroll>
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { SidewaysScrollProps } from './SidewaysScroll.type';

  let { label, children, ...restProps }: SidewaysScrollProps = $props();

  let outerWidth = $state(0);
  let innerWidth = $state(0);
  const scrolls = $derived(innerWidth > outerWidth);
</script>

<!-- svelte-warning: accepted — a scrolling region has to be in the tab order to be scrolled with the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:clientWidth={outerWidth}
  role={scrolls ? 'region' : undefined}
  aria-label={scrolls ? label : undefined}
  tabindex={scrolls ? 0 : undefined}
  {...concatClass(
    restProps,
    'focus-visible:outline-base-content relative overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2'
  )}>
  <div bind:offsetWidth={innerWidth} class="min-w-min">{@render children()}</div>
</div>
