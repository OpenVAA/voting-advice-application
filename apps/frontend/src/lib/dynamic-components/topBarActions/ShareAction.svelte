<!--@component

# Share action

The top-bar button that shares the Voter App, shown while the page's `share` action is on.

- A press hands the `dynamic.share.title` and `dynamic.share.description` texts and the link to the Web Share API where the browser has it. A cancelled share does nothing.
- Any other failure, or a browser without the Web Share API, copies the link instead and announces `components.share.linkCopied`, or `components.share.copyFailed`, in a polite status shown as a small toast under the button and emptied after four seconds.
- The link is always the front page in the current locale, made absolute against the request origin, never the current page: a shared link carries no answers, selections or results. Its preview is drawn by `OpenGraphTags`.
- Only the browser's own share sheet and clipboard are used: no third-party share endpoint is contacted, and no analytics event is sent.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { absoluteUrl } from '#lib/utils/shareImage.ts';
  import { page } from '$app/state';

  /** How long the copy status stays shown, in milliseconds. */
  const STATUS_DURATION = 4000;

  // `getRoute` is a stable rune handle; read `.current` directly.
  const { getRoute, t } = getAppContext();
  const { topBarSettings } = getLayoutContext();

  let status = $state('');
  let clearTimer: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => clearTimeout(clearTimer));

  function announce(text: string): void {
    clearTimeout(clearTimer);
    status = text;
    clearTimer = setTimeout(() => (status = ''), STATUS_DURATION);
  }

  async function share(): Promise<void> {
    const url = absoluteUrl(getRoute.current('Home'), page.url.origin);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('dynamic.share.title'), text: t('dynamic.share.description'), url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      announce(t('components.share.linkCopied'));
    } catch {
      announce(t('components.share.copyFailed'));
    }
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
      role="status"
      aria-live="polite"
      class={status
        ? 'bg-base-100 text-base-content px-sm py-xs absolute top-full right-0 z-10 rounded-md text-sm whitespace-nowrap shadow'
        : 'sr-only'}
      data-testid="header-share-status">{status}</span>
  </span>
{/if}
