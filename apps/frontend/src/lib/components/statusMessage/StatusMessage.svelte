<!--
@component Displays an error or success message, either centered in the available area with a large emoji or inline with a small one. The emoji is hidden from assistive technology in both layouts, so that the message is what is spoken. Use `ErrorMessage` or `SuccessMessage` rather than this component directly.

### Properties

- `kind`: Whether the message reports an `'error'` or a `'success'`, which sets its colour and emoji.
- `inline`: Whether to show an inline version of the message. By default the message tries to center itself in the available area and displays a large emoji. Default: `false`
- `message`: The message to display.
- `content`: Content shown below the message in the default, non-inline layout.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<StatusMessage kind="success" inline message="Password saved!" />
```
-->

<script lang="ts">
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { StatusMessageProps } from './StatusMessage.type';

  let { kind, inline = false, message, content, ...restProps }: StatusMessageProps = $props();

  const { t } = getComponentContext();

  /** Literal class names, so that Tailwind generates them. */
  const TEXT_CLASS = { error: 'text-error', success: 'text-success' } as const;

  const emoji = $derived(t(kind === 'error' ? 'dynamic.error.heroEmoji' : 'dynamic.success.heroEmoji'));

  const classes = $derived(
    inline
      ? 'inline-flex flex-row align-bottom gap-sm'
      : 'flex flex-col items-center justify-center h-full w-full gap-y-lg pb-safelgb pl-safelgl pr-safelgr pt-lg'
  );
</script>

<div {...concatClass(restProps, classes)}>
  {#if inline}
    <span class="{TEXT_CLASS[kind]} text-center"><span aria-hidden="true">{emoji}</span> {message}</span>
  {:else}
    {#if emoji}
      <figure role="presentation" class="my-lg">
        <HeroEmoji {emoji} />
      </figure>
    {/if}
    <h2 class="{TEXT_CLASS[kind]} text-center">{message}</h2>
    {@render content?.()}
  {/if}
</div>
