<!--
@component The place a page's bot check is drawn in, above the button that makes the request. The page asks for a token with `takeBotCheckToken` of `#lib/botCheck/index.ts`.

- It renders nothing while the deployment has the check off.
- The region takes no room, and is hidden from assistive technology, unless the provider wants the visitor to act: it then slides open and takes focus, so that a keyboard or screen reader user reaches it.
- When the check ends the region slides shut and gives focus back to the element that had it, unless the visitor has moved it elsewhere.
- Under reduced motion it opens and closes at once.
- A page holds one at most.

### Properties

- Any valid attributes of a `<div>` element.

### Usage

```tsx
<BotCheck />
<Button type="submit" variant="main" text={t('common.login')} />
```
-->

<script lang="ts">
  import { flushSync } from 'svelte';
  import { BOT_CHECK_REGION_ID, botCheckSiteKey, registerBotCheckRegion } from '#lib/botCheck/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import type { BotCheckProps } from './BotCheck.type';

  let { ...restProps }: BotCheckProps = $props();

  const { t } = getComponentContext();

  let open = $state(false);

  /** Makes the region's element the place the page's checks are drawn in while it is on the page. */
  function register(container: HTMLElement): () => void {
    /** The element that had focus when the region opened. */
    let opener: Element | null = null;
    return registerBotCheckRegion({
      container,
      open: () => {
        if (!open) opener = document.activeElement;
        // The region leaves `aria-hidden` before it takes focus.
        flushSync(() => (open = true));
        container.focus();
      },
      close: () => {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && container.contains(focused)) {
          focused.blur();
          if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
        }
        opener = null;
        open = false;
      }
    });
  }
</script>

{#if botCheckSiteKey()}
  <div
    style:transition-duration="{DELAY.sm}ms"
    {...concatClass(
      restProps,
      `grid w-full transition-[grid-template-rows,opacity] ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0'}`
    )}>
    <div class="min-h-0 overflow-hidden">
      <div
        id={BOT_CHECK_REGION_ID}
        role="group"
        aria-label={t('common.botCheck.label')}
        aria-hidden={open ? undefined : 'true'}
        tabindex="-1"
        class="pb-md flex justify-center"
        {@attach register}>
      </div>
    </div>
  </div>
{/if}
