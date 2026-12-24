<!--
@component An inline `ErrorMessage` inside an assertive live region. The region is rendered whether or not there is a message, so that a message put into it is announced: an alert inserted together with its message, while focus moves elsewhere, is often not read by VoiceOver. Use it for any inline error that appears after the user acts, instead of a conditional `role="alert"`.

### Properties

- `message`: The message to announce and show. Nothing is shown while it is empty, but the live region stays rendered.
- `collapseGap`: The gap of the surrounding flex column, `'sm'` or `'md'`, that the empty region takes back with a negative top margin. Default: none
- Any other property of `ErrorMessage` except `inline`, such as `id`, `class` or `data-testid`, which go to the message.

### Usage

```tsx
<LiveErrorMessage message={failure} collapseGap="md" data-testid="sign-in-error" />
```
-->

<script lang="ts">
  import ErrorMessage from './ErrorMessage.svelte';
  import type { LiveErrorMessageProps } from './LiveErrorMessage.type';

  let { message, collapseGap, ...restProps }: LiveErrorMessageProps = $props();

  /** Literal class names, so that Tailwind generates them. */
  const GAP_CLASS = { sm: '-mt-sm', md: '-mt-md' } as const;
</script>

<div aria-live="assertive" aria-atomic="true" class={message || !collapseGap ? undefined : GAP_CLASS[collapseGap]}>
  {#if message}
    <ErrorMessage inline {message} {...restProps} />
  {/if}
</div>
