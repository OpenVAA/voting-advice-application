<!--
@component Create navigation menus for the application in a predefined style.

### Properties

- `hidden`: Set to `true` to whenever the navigation is hidden. Default: `false`
- Any valid attributes of a `<nav>` element.

### Snippets

- children: The content of the navigation menu. It should mainly consist of `<NavGroup>` components containing `<NavItem>` components.

### Callback Props

- `onKeyboardFocusOut`: Called when the component loses a keyboard user's
  focus. This can be used to automatically close a drawer menu this is contained in.

### Accessibility

- Tab and Shift+Tab move through the items in order.
- The Up and Down arrow keys move to the previous and next item, wrapping at either end, and Home and End to the first and last.

### Usage

```tsx
<Navigation aria-label="Main navigation" onKeyboardFocusOut={closeDrawer}>
  <NavGroup>
    <NavItem href={getRoute.current(ROUTE.Info)} icon="info" text="Show info"/>
    <NavItem onclick={(e) => foo(e)} text="Do foo"/>
    <div>Some other content</div>
  </NavGroup>
  <NavGroup>
    <NavItem href={getRoute.current(ROUTE.Help)} icon="help" text="Show help"/>
  </NavGroup>
</Navigation>
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import { onKeyboardFocusOut } from '#lib/utils/onKeyboardFocusOut.ts';
  import type { NavigationProps } from './Navigation.type';

  let {
    hidden = false,
    onKeyboardFocusOut: onKeyboardFocusOutCallback = undefined,
    children,
    ...restProps
  }: NavigationProps = $props();

  /** The items the arrow keys move between: the links and the enabled buttons of the menu. */
  const ITEM_SELECTOR = 'a[href], button:not([disabled])';

  /**
   * Move focus between the menu's items with the arrow keys, Home and End.
   * @param event - The keyboard event.
   */
  function handleKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const nav = event.currentTarget as HTMLElement;
    const items = [...nav.querySelectorAll<HTMLElement>(ITEM_SELECTOR)].filter(
      (item) => item.getClientRects().length > 0
    );
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = current < 0 ? 0 : (current + 1) % items.length;
        break;
      case 'ArrowUp':
        next = current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    items[next].focus();
  }

  // Call the `onKeyboardFocusOut` callback when the component loses focus This can be used to automatically close a drawer menu this is contained in
  function keyboardFocusOut() {
    onKeyboardFocusOutCallback?.();
  }
</script>

<!-- The keys are those of the items inside, which bubble to the nav. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<nav
  use:onKeyboardFocusOut={keyboardFocusOut}
  onkeydown={handleKeydown}
  data-testid="nav-menu"
  {...concatClass(restProps, 'min-h-full w-4/5 max-w-sm bg-base-100')}
  class:hidden>
  {@render children?.()}
</nav>
