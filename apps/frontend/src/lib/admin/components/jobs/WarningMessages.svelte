<!--
@component Reusable component for displaying warning and error messages with scrolling.

### Properties

- `warnings`: Array of warning messages to display. Default: `[]`
- `errors`: Array of error messages to display. Default: `[]`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<WarningMessages warnings={warningMessages} errors={errorMessages} />
```
-->

<script lang="ts">
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { DEFAULT_MAX_MESSAGES, DEFAULT_MESSAGES_HEIGHT } from './shared';
  import type { WarningMessagesProps } from './WarningMessages.type';

  let { warnings = [], errors = [], ...restProps }: WarningMessagesProps = $props();

  const ctx = getAdminContext();
  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const { t } = ctx;

  const timeFormat = $derived(new Intl.DateTimeFormat(ctx.locale, { timeStyle: 'medium' }));

  // Combine warnings and errors for display, limiting to maxMessages, and reverse order (latest first)
  let allMessages = $derived([...(warnings ?? []), ...(errors ?? [])].slice(-DEFAULT_MAX_MESSAGES).reverse());
</script>

<!-- svelte-warning: accepted — the scroll region must take focus so that a keyboard user can scroll it (WCAG 2.1.1). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  {...concatClass(restProps, `bg-base-200 p-md rounded-lg ${DEFAULT_MESSAGES_HEIGHT} overflow-y-auto`)}
  tabindex="0"
  role="region"
  aria-label={t('adminApp.jobs.warningsAndErrors')}>
  <h3 class="text-warning mb-sm text-sm font-semibold">{t('adminApp.jobs.warningsAndErrors')}</h3>

  {#if allMessages.length === 0}
    <div class="text-neutral py-md text-center text-xs">{t('adminApp.jobs.noWarningsOrErrors')}</div>
  {:else}
    <div class="gap-y-xs flex flex-col text-xs">
      {#each allMessages as message}
        <div class="bg-base-100 gap-sm p-sm flex items-start rounded">
          <time class="text-neutral text-xs whitespace-nowrap" datetime={message.timestamp}>
            {timeFormat.format(new Date(message.timestamp))}
          </time>
          <span class="flex-1 {message.type === 'error' ? 'text-error' : 'text-warning'}">
            {t(message.key, message.params)}
          </span>
        </div>
      {/each}
    </div>
  {/if}
</div>
