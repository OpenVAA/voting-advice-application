<!--@component

# Share action

The top-bar button that shares the Voter App, shown while the page's `share` action is on.

- A press hands the `dynamic.share.title` and `dynamic.share.description` texts and the link to the Web Share API where the browser has it. A cancelled share copies nothing. A press while a share is unfinished does nothing.
- Any other failure, or a browser without the Web Share API, copies the link instead and announces `components.share.linkCopied`, or `components.share.copyFailed`, in a polite live region and in a small toast under the button, both emptied after four seconds. While it is shown, the toast is marked `data-share-toast` and `data-header-overlay`, which raises the header above the page.
- The link is always the front page in the current locale, made absolute against the request origin, never the current page: a shared link carries no answers, selections or results. Its preview is drawn by `OpenGraphTags`.
- Only the browser's own share sheet and clipboard are used: no third-party share endpoint is contacted.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Tracking events

- `share`: Dispatched when a share has ended: with `method: 'sheet'` and the outcome `completed` or `cancelled` for the browser's share sheet, or with `method: 'clipboard'` and the outcome `completed` for a copied link. A failed copy dispatches nothing.

### Usage

```tsx
<ShareAction />
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { absoluteUrl } from '#lib/utils/shareImage.ts';
  import { page } from '$app/state';
  import type { EventAttributes } from '#lib/analytics/events.schema.ts';

  type ShareResult = EventAttributes<'share'>;

  /** How long the copy status stays shown, in milliseconds. */
  const STATUS_DURATION = 4000;

  // `getRoute` is a stable rune handle; read `.current` directly.
  const { getRoute, t, track } = getAppContext();
  const { topBarSettings } = getLayoutContext();

  /** The text of the visible toast, or empty while none is shown. */
  let status = $state('');
  let clearTimer: ReturnType<typeof setTimeout> | undefined;
  /** Whether a share is unfinished. A browser refuses a second share sheet while one is open, and that refusal would otherwise copy the link beneath the open sheet. */
  let isSharing = false;

  /** Announces the toast's text to a screen reader. */
  const announcer = createLiveAnnouncer();

  onDestroy(() => clearTimeout(clearTimer));

  /** Share the front page's link and track how it went, unless an earlier share is unfinished. */
  async function share(): Promise<void> {
    if (isSharing) return;
    isSharing = true;
    try {
      const url = absoluteUrl(getRoute.current('Home'), page.url.origin);
      const result = (await openShareSheet(url)) ?? (await copyLink(url));
      // Tracked outside the attempts' own error handling, so that an error in tracking is never taken for a failed share or copy.
      if (result) track('share', result);
    } finally {
      isSharing = false;
    }
  }

  /**
   * Hand the link to the browser's share sheet.
   * @returns How the share ended, or `undefined` when there is no sheet or it failed.
   */
  async function openShareSheet(url: string): Promise<ShareResult | undefined> {
    if (typeof navigator.share !== 'function') return undefined;
    try {
      await navigator.share({ title: t('dynamic.share.title'), text: t('dynamic.share.description'), url });
      return { method: 'sheet', outcome: 'completed' };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError')
        return { method: 'sheet', outcome: 'cancelled' };
      return undefined;
    }
  }

  /**
   * Copy the link and announce whether that succeeded.
   * @returns The completed copy, or `undefined` when it failed.
   */
  async function copyLink(url: string): Promise<ShareResult | undefined> {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      announce(t('components.share.copyFailed'));
      return undefined;
    }
    announce(t('components.share.linkCopied'));
    return { method: 'clipboard', outcome: 'completed' };
  }

  /** Show `text` in the status and announce it, and empty both after `STATUS_DURATION`. */
  function announce(text: string): void {
    clearTimeout(clearTimer);
    status = text;
    announcer.announce(text);
    clearTimer = setTimeout(() => {
      status = '';
      announcer.announce('');
    }, STATUS_DURATION);
  }
</script>

{#if topBarSettings.current.actions.share === 'show'}
  <span class="relative inline-flex">
    <Button
      onclick={share}
      variant="icon"
      icon="share"
      text={t('components.share.button')}
      data-testid="header-share" />
    <span
      aria-hidden="true"
      class={status
        ? 'bg-base-100 text-base-content px-sm py-xs absolute end-0 top-full z-10 rounded-md text-sm whitespace-nowrap shadow'
        : 'hidden'}
      data-header-overlay={status ? '' : undefined}
      data-share-toast={status ? '' : undefined}>{status}</span>
    <span class="sr-only" role="status" aria-live="polite" data-testid="header-share-status">{announcer.message}</span>
  </span>
{/if}
