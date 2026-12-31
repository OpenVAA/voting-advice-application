<!--
@component A text cut to three lines. When some of it is left out, a button below it asks for the whole.

### Properties

- `label`: The accessible name of the button, which has to contain the text it shows, `common.showMore`.
- `onOpen`: Called when the user asks for the whole text.
- `children`: The text.

### Usage

```tsx
<CutText label="Show more: Ada Alpha, Education" onOpen={openAnswer}>{text}</CutText>
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { CutTextProps } from './CutText.type';

  let { label, onOpen, children }: CutTextProps = $props();

  const { t } = getComponentContext();

  let box = $state<HTMLElement>();
  let width = $state(0);
  let isCut = $state(false);

  $effect(() => {
    void [width, children];
    if (box) isCut = box.scrollHeight > box.clientHeight + 1;
  });
</script>

<!-- An answer is an inline block, whose lines would not be counted -->
<div bind:this={box} bind:clientWidth={width} class="line-clamp-3 w-full *:block">{@render children()}</div>
{#if isCut}
  <button
    type="button"
    class="text-primary min-h-touch w-full cursor-pointer font-bold"
    aria-label={label}
    onclick={onOpen}>{t('common.showMore')}</button>
{/if}
