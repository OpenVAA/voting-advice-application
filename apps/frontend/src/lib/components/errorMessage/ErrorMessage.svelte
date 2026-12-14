<!--
@component Used to display an error message. Also logs the error to the console.

### Properties

- `inline`: Whether to show an inline version of the message. By default the message tries to center itself in the available area and displays a large emoji. The inline version shows a small emoji before the message, hidden from assistive technology, so that the message is what is spoken. Default: `false`
- `message`: The message to display. Default: `t('error.default')`
- `logMessage`: The message to log in the console in development mode. Default: value of `message`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ErrorMessage />
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { HeroEmoji } from '../heroEmoji';
  import type { ErrorMessageProps } from './ErrorMessage.type';

  let { inline = false, message, logMessage, ...restProps }: ErrorMessageProps = $props();

  const { t } = getComponentContext();

  // Derived effective message so the prop isn't reassigned (Svelte 5).
  const effectiveMessage = $derived(message || t('error.default'));
  const emoji = t('dynamic.error.heroEmoji');

  ////////////////////////////////////////////////////////////////////
  // Log error
  ////////////////////////////////////////////////////////////////////

  $effect(() => {
    log.error(`[ErrorMessage] ${logMessage || effectiveMessage}`);
  });

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  const classes = $derived(
    inline
      ? 'inline-flex flex-row align-bottom gap-sm'
      : 'flex flex-col items-center justify-center h-full w-full gap-y-lg pb-safelgb pl-safelgl pr-safelgr pt-lg'
  );
</script>

<div data-testid="error-message" {...concatClass(restProps, classes)}>
  {#if inline}
    <span class="text-error text-center"><span aria-hidden="true">{emoji}</span> {effectiveMessage}</span>
  {:else}
    {#if emoji}
      <figure role="presentation" class="my-lg">
        <HeroEmoji {emoji} />
      </figure>
    {/if}
    <h2 class="text-error text-center">{effectiveMessage}</h2>
    <div class="text-center">{@html sanitizeHtml(t('error.content'))}</div>
  {/if}
</div>
