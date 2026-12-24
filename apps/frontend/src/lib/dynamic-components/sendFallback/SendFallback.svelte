<!--
@component The block a form shows when it could not send: an alert saying so, which takes focus when the block appears, the user's message in a readonly field they can select, a Copy button and an email link to the published contact whose body begins with the message. When the clipboard is refused, Copy selects the text and a sentence says that it was not copied. When the message does not fit the email link, the link carries a shortened message and a sentence says so and asks the user to paste the copied text instead.

### Properties

- `message`: The sentence that says what failed, shown in the alert.
- `text`: The user's message.
- `extra`: Lines put first in the email's body, e.g. the rating. Default: none
- `to`: The address the email is written to. Without one no email link is shown.
- `subject`: The subject of the email.
- `context`: Compact context lines appended after the message in the email while they fit. Default: none
- `textField`: The caller's own field holding `text`. With it the block shows no field of its own and selects that one when the clipboard is refused. Default: none
- `focusOnMount`: Whether the alert takes focus when the block appears. Default: `true`
- `messageLabel`: The visible label of the readonly field. Default: `t('components.sendFallback.messageLabel')`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<SendFallback
  message={t('feedback.error.message')}
  text={description}
  extra={[ratingLine]}
  to={ctx.appSettings.admin.email}
  subject={t('feedback.error.emailSubject', { appName })} />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { getEmailUrl } from '#lib/utils/email.ts';
  import type { SendFallbackProps } from './SendFallback.type';

  let {
    message,
    text,
    extra,
    to,
    subject,
    context,
    textField,
    focusOnMount = true,
    messageLabel,
    ...restProps
  }: SendFallbackProps = $props();

  const { t } = getComponentContext();
  const id = $props.id();

  let alertElement: HTMLParagraphElement | undefined = $state();
  let textElement: HTMLTextAreaElement | undefined = $state();
  let copyStatus = $state('');

  const email = $derived.by(() => {
    if (!to) return undefined;
    const body = extra?.length ? `${extra.join('\n')}\n\n${text}` : text;
    return getEmailUrl({ subject, to, body, context });
  });

  onMount(() => {
    if (focusOnMount) alertElement?.focus();
  });

  /**
   * Copy the message to the clipboard, or select it for the user to copy when the clipboard is refused, and say which happened.
   */
  async function copy(): Promise<void> {
    copyStatus = '';
    try {
      if (!navigator.clipboard) throw new Error('No clipboard');
      await navigator.clipboard.writeText(text);
      copyStatus = t('components.sendFallback.copied');
    } catch {
      const field = textField ?? textElement;
      field?.focus();
      field?.select();
      copyStatus = t('components.sendFallback.copyFailed');
    }
  }
</script>

<div data-testid="send-fallback" {...concatClass(restProps, 'grid gap-md')}>
  <p bind:this={alertElement} role="alert" tabindex="-1" class="text-warning mb-0 text-center">{message}</p>
  {#if !textField}
    <div class="gap-sm grid">
      <label for="{id}-text" class="font-bold">{messageLabel ?? t('components.sendFallback.messageLabel')}</label>
      <textarea
        bind:this={textElement}
        id="{id}-text"
        readonly
        value={text}
        data-testid="send-fallback-text"
        class="textarea vaa-control-edge min-h-[6rem] w-full resize-y"></textarea>
    </div>
  {/if}
  <div class="gap-md flex flex-wrap items-center justify-center">
    <Button type="button" onclick={copy} text={t('components.sendFallback.copy')} data-testid="send-fallback-copy" />
    {#if email}
      <a href={email.href} class="bg-base-300 px-lg py-md rounded-full" data-testid="send-fallback-mailto">{to}</a>
    {/if}
  </div>
  <p role="status" class="mb-0 text-center">{copyStatus}</p>
  {#if email?.truncated}
    <p class="mb-0 text-center" data-testid="send-fallback-truncated">{t('components.sendFallback.truncated')}</p>
  {/if}
</div>
