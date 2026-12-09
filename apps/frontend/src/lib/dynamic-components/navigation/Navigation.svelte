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

- The items are one tab stop: Tab and Shift+Tab reach one item, the first until another has had focus, and pass the others. Other controls in the menu, such as a select, keep their own tab stop.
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

  let nav: HTMLElement | undefined = $state();

  /** The item that is the menu's one tab stop. The others are reached with the arrow keys. */
  let tabStop: HTMLElement | undefined;

  /**
   * Make one item the menu's only tab stop, so that Tab passes the menu in one step in every browser: Safari's default setting would otherwise skip the links and stop on the buttons alone.
   * @param item - The item to make the tab stop, or none to keep the current one while it is still in the menu, else the first item.
   */
  function setTabStop(item?: HTMLElement): void {
    if (!nav) return;
    const items = [...nav.querySelectorAll<HTMLElement>(ITEM_SELECTOR)];
    const stop = item ?? (tabStop && items.includes(tabStop) ? tabStop : items[0]);
    for (const other of items) other.tabIndex = other === stop ? 0 : -1;
    tabStop = stop;
  }

  // The items change with the session and the page, so the tab stop is kept on one of those present.
  $effect(() => {
    if (!nav) return;
    setTabStop();
    const observer = new MutationObserver(() => setTabStop());
    observer.observe(nav, { childList: true, subtree: true });
    return () => observer.disconnect();
  });

  /**
   * Make an item the tab stop when it gets focus, by the arrow keys, a click or a script.
   * @param event - The focus event, bubbled from the item.
   */
  function handleFocusin(event: FocusEvent): void {
    const item = event.target;
    if (item instanceof HTMLElement && item.matches(ITEM_SELECTOR) && item !== tabStop) setTabStop(item);
  }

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

<!-- The keys and focus are those of the items inside, which bubble to the nav. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<nav
  bind:this={nav}
  use:onKeyboardFocusOut={keyboardFocusOut}
  onkeydown={handleKeydown}
  onfocusin={handleFocusin}
  data-testid="nav-menu"
  {...concatClass(restProps, 'min-h-full w-4/5 max-w-sm bg-base-100')}
  class:hidden>
  {@render children?.()}
</nav>
