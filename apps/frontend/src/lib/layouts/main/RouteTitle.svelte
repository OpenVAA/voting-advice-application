<!--@component

# Route title

Makes a page's title known outside the page: the document title is the title and the app's name, and the title is given to the layout's route announcer, which a screen reader reads after a navigation. It renders nothing in place.

### Properties

- `title`: the page's title, already in the user's language.

### Usage

```tsx
<RouteTitle {title} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';

  let { title }: { title: string } = $props();

  const { t } = getComponentContext();
  const { setRouteTitle } = getLayoutContext();

  // The registrar runs again when the title changes; its own cleanup resets the announcer on unmount.
  $effect(() => {
    setRouteTitle(title);
  });
</script>

<svelte:head>
  <title>{title} – {t('dynamic.appName')}</title>
</svelte:head>
