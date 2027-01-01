<!--
@component A menu that opens below a button: a few actions or links, or a choice of one.

### Properties

- `label`: What the menu is for, as its accessible name.
- `items`: The items, in order, each `{ id, text, icon?, href? }`.
- `selected`: The `id` of the item in effect, which makes the menu a choice of one with that item checked. Default: `undefined`
- `align`: Where the menu hangs below its button, `'start'`, `'center'` or `'end'`. Default: `'start'`
- Any valid attributes of a `<div>` element, given to the element around the button and the menu

### Snippet Props

- `trigger`: The button that opens the menu, which must be given all of the snippet's attributes.

### Callbacks

- `onSelect`: Called with the item pressed. A link is followed too.

### Accessibility

- Follows the WAI-ARIA menu button pattern. Opening moves the focus to the item in effect or the first one, the up and down arrows, `Home` and `End` move between the items, `Escape` closes the menu and gives the focus back to the button, and so does a press of an item. `Tab` closes it too.
- A press outside closes the menu.

### Usage

```tsx
<Menu {label} {items} selected={order} onSelect={({ id }) => (order = id)}>
  {#snippet trigger(attributes)}<Button text={label} {...attributes} />{/snippet}
</Menu>
```
-->

<script lang="ts" generics="TItem extends MenuItem">
  import { tick } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { MenuItem, MenuProps } from './Menu.type';

  let { label, items, selected, align = 'start', trigger, onSelect, ...restProps }: MenuProps<TItem> = $props();

  const id = $props.id();

  let isOpen = $state(false);
  let root = $state<HTMLElement>();
  let menu = $state<HTMLElement>();

  function itemElements(): Array<HTMLElement> {
    return [...(menu?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? [])];
  }

  async function toggle(): Promise<void> {
    isOpen = !isOpen;
    await tick();
    if (!isOpen) return;
    const index = items.findIndex((item) => item.id === selected);
    itemElements()[Math.max(0, index)]?.focus();
  }

  function close(): void {
    isOpen = false;
    root?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-trigger`)}`)?.focus();
  }

  function press(item: TItem): void {
    close();
    onSelect?.(item);
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // Not for a drawer the menu may be in
      event.stopPropagation();
      event.preventDefault();
      return close();
    }
    if (event.key === 'Tab') {
      isOpen = false;
      return;
    }
    const elements = itemElements();
    const next = rovingIndex(event, elements.indexOf(event.target as HTMLElement), elements.length, 'vertical');
    if (next === undefined) return;
    event.preventDefault();
    elements[next].focus();
  }
</script>

<svelte:window
  onpointerdown={({ target }) => {
    if (isOpen && !root?.contains(target as Node)) isOpen = false;
  }} />

<div bind:this={root} {...concatClass(restProps, 'relative z-5')}>
  {@render trigger({
    id: `${id}-trigger`,
    'aria-haspopup': 'menu',
    'aria-expanded': isOpen,
    'aria-controls': isOpen ? id : undefined,
    onclick: toggle
  })}
  {#if isOpen}
    <!-- Takes the press that closes the menu, so that nothing under it does -->
    <div class="fixed inset-0" role="presentation" onclick={() => (isOpen = false)}></div>
    <div
      bind:this={menu}
      {id}
      role="menu"
      tabindex="-1"
      aria-label={label}
      class={[
        'bg-base-100 text-base-content border-base-300 absolute top-full mt-8 w-max max-w-[min(80vw,calc(100vw-8.5rem))] overflow-hidden rounded-lg border py-4 shadow-xl',
        { start: 'start-0', center: 'start-1/2 -translate-x-1/2', end: 'end-0' }[align]
      ]}
      onkeydown={handleKeydown}>
      {#each items as item (item.id)}
        {@const isSelected = item.id === selected}
        <svelte:element
          this={item.href === undefined ? 'button' : 'a'}
          type={item.href === undefined ? 'button' : undefined}
          href={item.href}
          role={selected === undefined ? 'menuitem' : 'menuitemradio'}
          aria-checked={selected === undefined ? undefined : isSelected}
          tabindex="-1"
          class={[
            'hover:bg-base-300 min-h-touch focus-visible:outline-base-content flex w-full cursor-pointer items-center gap-8 px-12 text-start focus-visible:outline-2 focus-visible:-outline-offset-2',
            (isSelected || selected === undefined) && 'text-primary',
            isSelected && 'font-bold'
          ]}
          data-testid="menu-item-{item.id}"
          onclick={() => press(item)}>
          {#if selected !== undefined}
            <Icon name="check" size="sm" class={isSelected ? undefined : 'invisible'} />
          {:else if item.icon}
            <Icon name={item.icon} />
          {/if}
          {item.text}
        </svelte:element>
      {/each}
    </div>
  {/if}
</div>
