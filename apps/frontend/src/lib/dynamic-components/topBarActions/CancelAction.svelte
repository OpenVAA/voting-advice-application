<!--@component

# Cancel action

The top-bar button that cancels what the page is doing, shown while the page's `cancel` action is on and the page has set its callback.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Usage

```tsx
<CancelAction />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';

  const { t } = getAppContext();
  const { topBarSettings } = getLayoutContext();
</script>

{#if topBarSettings.current.actions.cancel === 'show' && topBarSettings.current.actions.cancelButtonCallback}
  <Button
    class="!text-warning"
    variant="icon"
    icon="close"
    text={topBarSettings.current.actions.cancelButtonLabel || t('common.cancel')}
    onclick={topBarSettings.current.actions.cancelButtonCallback} />
{/if}
