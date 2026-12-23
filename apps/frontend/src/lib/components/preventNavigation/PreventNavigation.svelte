<!--
@component Functional component used to block user navigation with a native question, built on `holdUnsavedNavigation`: a navigation is cancelled while the question is open and followed once the user agrees. Something that ends the page's state without navigating first, the logout modal, finds the same guard through `navigationGuards` and asks nothing. While `holdNavigationWhile` holds navigations, during a sign-out, the guard asks nothing and does not stop the tab from closing.

### Properties

- `active`: Whether the navigation should be prevented or not. This can also be callback to cater for changes that would required re-rendering the component.
- `onCancel`: A callback function that is called when the navigation is about to be cancelled, or when the user chose to stay in the logout modal.
- `onConfirm`: A callback function that is called when the navigation is about to be confirmed, or after the sign-out that an answer to the logout modal led to.

### Usage
```tsx
<PreventNavigation active={() => hasUnsaved} onConfirm={resetAnswers} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { holdUnsavedNavigation } from './holdUnsavedNavigation.svelte';
  import type { PreventNavigationProps } from './PreventNavigation.type';

  let { active, onCancel, onConfirm }: PreventNavigationProps = $props();

  const { t } = getComponentContext();

  function isActive(): boolean {
    return active === true || (typeof active === 'function' && active());
  }

  const hold = holdUnsavedNavigation({
    isActive,
    ask: (leave) => {
      if (!window.confirm(t('components.preventNavigation.unsavedChanges'))) {
        onCancel?.();
        return;
      }
      onConfirm?.();
      hold.follow(leave);
    },
    keep: () => onCancel?.(),
    discard: () => onConfirm?.()
  });
</script>
