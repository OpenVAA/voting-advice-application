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
  import { StatusMessage } from '#lib/components/statusMessage/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import type { ErrorMessageProps } from './ErrorMessage.type';

  let { inline = false, message, logMessage, ...restProps }: ErrorMessageProps = $props();

  const { t } = getComponentContext();

  const effectiveMessage = $derived(message || t('error.default'));

  $effect(() => {
    log.error(`[ErrorMessage] ${logMessage || effectiveMessage}`);
  });
</script>

<StatusMessage kind="error" data-testid="error-message" {...restProps} {inline} message={effectiveMessage}>
  {#snippet content()}
    <div class="text-center [&_a]:underline">{@html sanitizeHtml(t('error.content'))}</div>
  {/snippet}
</StatusMessage>
