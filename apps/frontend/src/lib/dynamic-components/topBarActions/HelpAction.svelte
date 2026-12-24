<!--@component

# Help action

The top-bar link to the help page, shown while the page's `help` action is on.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Usage

```tsx
<HelpAction />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';

  // `getRoute` is a stable rune handle; read `.current` directly.
  const { getRoute, t } = getAppContext();
  const { topBarSettings } = getLayoutContext();
</script>

{#if topBarSettings.current.actions.help === 'show'}
  <Button href={getRoute.current('Help')} variant="icon" icon="help" text={t('help.title')} data-testid="header-help" />
{/if}
