<!--
@component Reusable component for displaying informational messages with scrolling.

### Properties

- `messages`: Array of informational messages to display. Default: `[]`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<InfoMessages messages={jobMessages} />
```
-->

<script lang="ts">
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { DEFAULT_MAX_MESSAGES, DEFAULT_MESSAGES_HEIGHT } from './shared';
  import type { InfoMessagesProps } from './InfoMessages.type';

  let { messages = undefined, ...restProps }: InfoMessagesProps = $props();

  const ctx = getAdminContext();
  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const { t } = ctx;

  const timeFormat = $derived(new Intl.DateTimeFormat(ctx.locale, { timeStyle: 'medium' }));

  // Get the most recent messages and reverse order (latest first)
  let displayMessages = $derived(messages?.slice(-DEFAULT_MAX_MESSAGES).reverse() ?? []);
</script>

<!-- svelte-warning: accepted — the scroll region must take focus so that a keyboard user can scroll it (WCAG 2.1.1). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  {...concatClass(restProps, `bg-base-200 p-md rounded-lg ${DEFAULT_MESSAGES_HEIGHT} overflow-y-auto`)}
  tabindex="0"
  role="region"
  aria-label={t('adminApp.jobs.infoMessages')}>
  <h3 class="text-info mb-sm text-sm font-semibold">{t('adminApp.jobs.infoMessages')}</h3>

  {#if displayMessages.length === 0}
    <div class="text-neutral py-md text-center text-xs">{t('adminApp.jobs.noInfoMessages')}</div>
  {:else}
    <div class="gap-y-xs flex flex-col text-xs">
      {#each displayMessages as message}
        <div class="bg-base-100 gap-sm p-sm flex items-start rounded">
          <time class="text-neutral text-xs whitespace-nowrap" datetime={message.timestamp}>
            {timeFormat.format(new Date(message.timestamp))}
          </time>
          <span class="flex-1">{t(message.key, message.params)}</span>
        </div>
      {/each}
    </div>
  {/if}
</div>
