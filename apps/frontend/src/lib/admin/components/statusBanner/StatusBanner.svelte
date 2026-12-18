<!--@component

# Status banner

A persistent line reporting an action's outcome or a condition of the page. It stays until its message is replaced, the page is left or, for a dismissible banner, Dismiss message is pressed.

- `live` mode: the outer element carries `role="status"`, `aria-live="polite"` and `aria-atomic="true"`. It must be mounted before the first message, or that message is not announced, so a page renders the banner unconditionally and changes only `message`.
- `alert` mode: the outer element carries `role="alert"`, for a failure present when the page renders or a refusal that must interrupt.
- `static` mode: no role, for a standing condition that a control's `aria-describedby` names.
- The tone is told by the icon and the words, never by colour alone.
- The box renders only while `message` is non-empty or `children` are given.

### Dismissal

- A `success` or `error` banner in `live` or `alert` mode ends with a Dismiss message button; a `static`, `info` or `warning` banner carries one only with `dismissible`.
- A press hides the box; the outer element, and with it the live region, stays mounted. Dismiss message is a plain `type="button"`, so a banner inside a form never submits it.
- The box shows again when the message and children become empty and a message comes back, and when `dismissKey` changes. A caller whose identical text can recur from a new event passes a new `dismissKey` per event.
- After a press, focus goes to `focusAfterDismiss()`'s element; when it returns nothing, inside a dialog to the dialog's first focusable control after the banner (its close button when nothing else follows), else to the page's `h1`.

### Properties

- `mode`: `'live'`, `'alert'` or `'static'`. Default: `'live'`
- `tone`: `'info'`, `'success'`, `'warning'` or `'error'`. Default: `'info'`
- `message`: the message.
- `children`: a link or a short list after the message.
- `dismissible`: whether the box carries Dismiss message. Default: `true` for a `success` or `error` banner that is not `static`
- `dismissKey`: the value a dismissal hides. Default: `message`
- `messageId`: the id of the message `span`, for a control's `aria-describedby`.
- Any valid attributes of a `<div>` element, set on the outer element.

### Callbacks

- `onDismiss`: called when Dismiss message is pressed.
- `focusAfterDismiss`: returns the element to focus after a dismissal.

### Usage

```tsx
<StatusBanner tone={outcome === 'sent' ? 'success' : 'error'} message={status ? t(status) : ''} data-testid="admin-status" />
<StatusBanner mode="alert" tone="error" message={t('adminApp.contestants.loadFailed')} dismissKey={reply} />
```
-->

<script lang="ts" module>
  /** The dismissed key before any dismissal: unequal to every key, `undefined` included. */
  const NOT_DISMISSED = Symbol('not dismissed');

  const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
</script>

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { StatusBannerProps, StatusBannerTone } from './StatusBanner.type';

  let {
    mode = 'live',
    tone = 'info',
    message,
    children,
    dismissible,
    dismissKey,
    onDismiss,
    focusAfterDismiss,
    messageId,
    ...restProps
  }: StatusBannerProps = $props();

  const { t } = getAppContext();

  const TONES: Record<StatusBannerTone, { border: string; icon: IconName }> = {
    info: { border: 'border-info', icon: 'info' },
    success: { border: 'border-success', icon: 'check' },
    warning: { border: 'border-warning', icon: 'warning' },
    error: { border: 'border-error', icon: 'important' }
  };

  let root = $state<HTMLDivElement | undefined>();
  // Raw, so an object key is compared by identity rather than through a proxy of it.
  let dismissedKey = $state.raw<unknown>(NOT_DISMISSED);

  const toneStyle = $derived(TONES[tone]);
  const hasContent = $derived(!!message || !!children);
  const canDismiss = $derived(dismissible ?? ((tone === 'success' || tone === 'error') && mode !== 'static'));
  const currentKey = $derived(dismissKey === undefined ? message : dismissKey);
  const shown = $derived(hasContent && dismissedKey !== currentKey);
  const dismissTestId = $derived(
    restProps['data-testid'] ? `${restProps['data-testid']}-dismiss` : 'status-banner-dismiss'
  );

  // An emptied banner forgets its dismissal, so the same text shows again when it comes back. A pre-effect writes only `dismissedKey`, before the box renders; a derived flag cannot see an empty state it is never read in.
  $effect.pre(() => {
    if (!hasContent) dismissedKey = NOT_DISMISSED;
  });

  /** The live-region attributes of the root for each `mode`. */
  const roleAttributes = $derived(
    mode === 'alert'
      ? { role: 'alert' }
      : mode === 'live'
        ? { role: 'status', 'aria-live': 'polite' as const, 'aria-atomic': 'true' as const }
        : {}
  );

  /** The element focus goes to when the caller names none. */
  function fallbackFocus(): HTMLElement | null {
    const dialog = root?.closest('dialog');
    if (dialog && root) {
      const banner = root;
      const controls = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !banner.contains(el));
      return (
        controls.find((el) => banner.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) ??
        controls.at(-1) ??
        null
      );
    }
    const heading = document.querySelector<HTMLElement>('h1');
    if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    return heading;
  }

  function dismiss(): void {
    const target = focusAfterDismiss?.() || fallbackFocus();
    dismissedKey = currentKey;
    onDismiss?.();
    target?.focus();
  }
</script>

{#snippet box()}
  {#if shown}
    <div class="gap-sm rounded-box bg-base-200 p-md text-base-content flex items-start border-s-4 {toneStyle.border}">
      <Icon name={toneStyle.icon} aria-hidden="true" />
      <div class="gap-xs flex grow flex-col">
        {#if message}
          <span id={messageId}>{message}</span>
        {:else if messageId}
          <span id={messageId}></span>
        {/if}
        {@render children?.()}
      </div>
      {#if canDismiss}
        <Button
          type="button"
          variant="icon"
          icon="close"
          text={t('adminApp.components.statusBanner.dismiss')}
          onclick={dismiss}
          class="-my-sm"
          data-testid={dismissTestId} />
      {/if}
    </div>
  {:else if messageId}
    <span id={messageId}></span>
  {/if}
{/snippet}

<!-- bind: keep — root is a $state single ref, read to find the dialog the banner sits in -->
<div bind:this={root} {...concatClass(restProps, '')} {...roleAttributes}>
  {@render box()}
</div>
