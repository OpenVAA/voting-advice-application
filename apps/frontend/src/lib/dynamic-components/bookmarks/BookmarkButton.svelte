<!--@component

# Bookmark button

A toggle that adds an entity, as nominated in one election and constituency, to the voter's bookmarks or removes it. It is named after the entity and tells its state by `aria-pressed`.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `nomination`: The nomination to bookmark.
- Any valid properties of a `<Button>` component.

### Tracking events

- `entity_bookmark`: Dispatched by the bookmarks when the voter adds or removes one.

### Usage

```tsx
<BookmarkButton {nomination} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { BookmarkButtonProps } from './BookmarkButton.type';

  let { nomination, ...restProps }: BookmarkButtonProps = $props();

  const { bookmarks, t } = getVoterContext();

  const bookmarked = $derived(bookmarks.isBookmarked(nomination));
</script>

<!-- The filled icon tells the state, so the button is not shaded for being pressed. -->
<Button
  onclick={() => bookmarks.toggle(nomination)}
  variant="icon"
  icon={bookmarked ? 'bookmarked' : 'bookmark'}
  text={t('bookmarks.toggle', { name: nomination.entity.name })}
  aria-pressed={bookmarked}
  data-testid="entity-bookmark"
  {...concatClass(restProps, 'not-hover:[--btn-bg:transparent]')} />
