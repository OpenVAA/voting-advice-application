<!--@component

# Return action

The top-bar button that leaves the current page, shown while the page's `return` action is on. It runs the page's own return callback, or else goes to the app's home.

### Properties

- `home`: The address of the app's home, where the button goes when the page sets no callback.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Usage

```tsx
<ReturnAction home={getRoute.current('Home')} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { goto } from '$app/navigation';
  import type { ReturnActionProps } from './ReturnAction.type';

  let { home }: ReturnActionProps = $props();

  const { t } = getAppContext();
  const { topBarSettings } = getLayoutContext();
</script>

{#if topBarSettings.current.actions.return === 'show'}
  <Button
    class="!text-neutral"
    variant="icon"
    icon="close"
    text={topBarSettings.current.actions.returnButtonLabel || t('common.return')}
    onclick={topBarSettings.current.actions.returnButtonCallback || (() => goto(home))} />
{/if}
