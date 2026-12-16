<!--@component

# Status banner

A persistent line reporting an action's outcome or a condition of the page. It is never dismissed by itself and has no close button: it stays until its message is replaced or the page is left.

- `live` mode: the outer element carries `role="status"`, `aria-live="polite"` and `aria-atomic="true"`. It must be mounted before the first message, or that message is not announced, so a page renders the banner unconditionally and changes only `message`.
- `alert` mode: the outer element carries `role="alert"`, for a failure present when the page renders or a refusal that must interrupt.
- `static` mode: no role, for a standing condition that a control's `aria-describedby` names.
- The tone is told by the icon and the words, never by colour alone.
- The box renders only while `message` is non-empty or `children` are given.

### Properties

- `mode`: `'live'`, `'alert'` or `'static'`. Default: `'live'`
- `tone`: `'info'`, `'success'`, `'warning'` or `'error'`. Default: `'info'`
- `message`: the message.
- `children`: a link or a short list after the message.
- Any valid attributes of a `<div>` element, set on the outer element.

### Usage

```tsx
<StatusBanner tone={outcome === 'sent' ? 'success' : 'error'} message={status ? t(status) : ''} data-testid="admin-status" />
<StatusBanner mode="alert" tone="error" message={t('adminApp.contestants.loadFailed')} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { StatusBannerProps, StatusBannerTone } from './StatusBanner.type';

  let { mode = 'live', tone = 'info', message, children, ...restProps }: StatusBannerProps = $props();

  const TONES: Record<StatusBannerTone, { border: string; icon: IconName }> = {
    info: { border: 'border-info', icon: 'info' },
    success: { border: 'border-success', icon: 'check' },
    warning: { border: 'border-warning', icon: 'warning' },
    error: { border: 'border-error', icon: 'important' }
  };

  const toneStyle = $derived(TONES[tone]);
  const hasContent = $derived(!!message || !!children);
</script>

{#snippet box()}
  {#if hasContent}
    <div class="gap-sm rounded-box bg-base-200 p-md text-base-content flex items-start border-s-4 {toneStyle.border}">
      <Icon name={toneStyle.icon} aria-hidden="true" />
      <div class="gap-xs flex flex-col">
        {#if message}
          <span>{message}</span>
        {/if}
        {@render children?.()}
      </div>
    </div>
  {/if}
{/snippet}

{#if mode === 'alert'}
  <div {...concatClass(restProps, '')} role="alert">
    {@render box()}
  </div>
{:else if mode === 'static'}
  <div {...concatClass(restProps, '')}>
    {@render box()}
  </div>
{:else}
  <div {...concatClass(restProps, '')} role="status" aria-live="polite" aria-atomic="true">
    {@render box()}
  </div>
{/if}
