<!--@component

# Waiting

An area that waits for its data. The sign that it waits comes only after a moment, so that a quick answer shows none, and it fades in and out; meanwhile the content stays in place, faded and out of reach.

### Properties

- `waiting`: whether the area waits.
- `children`: the area's content.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<Waiting waiting={!!navigating.to}>
  <AdminTable {rows} {columns} />
</Waiting>
```
-->

<script lang="ts" module>
  /** How long a wait may last, in milliseconds, before it is shown. */
  const GRACE = 300;
</script>

<script lang="ts">
  import { fade } from 'svelte/transition';
  import { Loading } from '#lib/components/loading/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { WaitingProps } from './Waiting.type';

  let { waiting, children, ...restProps }: WaitingProps = $props();

  let shown = $state(false);
  $effect(() => {
    if (!waiting) {
      shown = false;
      return;
    }
    const timer = setTimeout(() => (shown = true), GRACE);
    return () => clearTimeout(timer);
  });
</script>

<div {...concatClass(restProps, 'relative flex min-w-0 grow flex-col')} aria-busy={waiting}>
  <div class={['flex min-w-0 grow flex-col transition-opacity duration-200', shown && 'opacity-40']} inert={shown}>
    {@render children?.()}
  </div>
  <div class="pointer-events-none absolute inset-x-0 top-0 flex max-h-[60vh] min-h-96 items-center justify-center">
    {#if shown}
      <div transition:fade={{ duration: 200 }} data-testid="waiting-sign"><Loading size="lg" /></div>
    {/if}
  </div>
</div>
