<!--@component

# Empty state

The sentence a list shows when it has no rows at all, or when a search or filter narrows it to none. The copy is the caller's.

- It has no live role: the page's live total line announces list changes.

### Properties

- `message`: the sentence.
- `icon`: an icon above the message.
- `action`: one action below the message, usually a `Button`.
- Any valid attributes of a `<div>` element, set on the outer element.

### Usage

```tsx
<EmptyState message={t('adminApp.contestants.noResults')} data-testid="admin-contestants-no-results" />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { EmptyStateProps } from './EmptyState.type';

  let { message, icon, action, ...restProps }: EmptyStateProps = $props();
</script>

<div {...concatClass(restProps, 'flex flex-col items-center gap-md py-lg text-center')}>
  {#if icon}
    <Icon name={icon} size="lg" class="text-secondary" aria-hidden="true" />
  {/if}
  <p>{message}</p>
  {@render action?.()}
</div>
