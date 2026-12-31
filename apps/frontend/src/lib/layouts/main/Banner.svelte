<!--@component

# Banner component

The container of the secondary action buttons in the header. It is static: each app's root layout supplies its own actions as a snippet, passed through `Layout` and `Header`, and the banner renders them.

### Properties

- `actions`: The app's top-bar actions.

### Usage

```tsx
<Banner>
  {#snippet actions()}
    <VoterTopBarActions />
  {/snippet}
</Banner>
```
-->

<script lang="ts">
  import type { Snippet } from 'svelte';

  let { actions }: { actions?: Snippet } = $props();
</script>

<!-- On a narrow screen the icon buttons are only as wide as a touch target, which leaves room for the logo. -->
<div class="vaa-basicPage-actions flex gap-0 max-sm:[&_.btn]:px-10" style:--headerIcon-color="var(--color-primary)">
  {@render actions?.()}
</div>

<style>
  /* Colours the enabled links and buttons that other components render into the actions container; a disabled link carries `aria-disabled`, a disabled button `disabled`. */
  :global(.vaa-basicPage-actions > a:not([aria-disabled='true'])),
  :global(.vaa-basicPage-actions > * > a:not([aria-disabled='true'])),
  :global(.vaa-basicPage-actions > button:not([disabled])),
  :global(.vaa-basicPage-actions > * > button:not([disabled])) {
    color: var(--headerIcon-color);
  }
</style>
