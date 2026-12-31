<!--@component

# Bookmarks action

The top-bar link to the voter's bookmarks, with their number, shown while the page's `bookmarks` action is on.

### Dynamic component

Accesses `LayoutContext` and `VoterContext`.

### Usage

```tsx
<BookmarksAction />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { InfoBadge } from '#lib/components/infoBadge/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const { bookmarks, getRoute, t } = getVoterContext();
  const { topBarSettings } = getLayoutContext();

  const numBookmarks = $derived(bookmarks.items.length);
</script>

{#if topBarSettings.current.actions.bookmarks === 'show'}
  <Button
    href={getRoute.current('Bookmarks')}
    variant="icon"
    icon="bookmarks"
    text={numBookmarks ? t('bookmarks.openList', { numBookmarks }) : t('bookmarks.title')}
    data-testid="voter-banner-bookmarks">
    {#snippet badge()}
      {#if numBookmarks}
        <InfoBadge text={`${numBookmarks}`} aria-hidden="true" />
      {/if}
    {/snippet}
  </Button>
{/if}
