<!--@component

# Actions menu

A button that opens a menu of what can be done to one item: a row of a list, or the subject of a page. Keep an item's most common action as a button of its own beside the menu.

- An item is an action, or a link when it has an `href`.
- An item with a `disabledReason` shows the reason, can be reached by keyboard and does nothing.
- The menu opens above a modal dialog that holds its button, and Escape closes the menu alone.
- Focus moves into the menu when it opens and back to the button when it closes.

### Properties

- `label`: the name of the menu and its button.
- `items`: `{ id, label, icon?, href?, onSelect?, destructive?, disabledReason?, testId? }` per item.
- `variant`, `icon`, `iconPos`, `color`, `disabled`, `id`, `class`, `data-testid`: given to the `Button`. Default: `variant="icon"`, `icon="more"`

### Usage

```tsx
<ActionsMenu
  label={t('adminApp.elections.actionsOf', { name })}
  items={[
    { id: 'edit', label: t('common.edit'), icon: 'create', href: editHref },
    { id: 'delete', label: t('common.delete'), icon: 'trash', destructive: true, onSelect: () => dialog?.openDialog() }
  ]} />
```
-->

<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { closeOnEscape, POPUP_CLASS, popupTarget } from '../popup';
  import type { ActionsMenuItem, ActionsMenuProps } from './ActionsMenu.type';

  let { label, items, id, variant = 'icon', icon = 'more', ...restProps }: ActionsMenuProps = $props();

  let open = $state(false);
  let trigger = $state<HTMLElement | null>(null);

  closeOnEscape(
    () => open,
    () => (open = false)
  );

  function handleSelect(event: Event, item: ActionsMenuItem): void {
    if (item.disabledReason) event.preventDefault();
    else item.onSelect?.();
  }
</script>

{#snippet content(item: ActionsMenuItem)}
  {#if item.icon}<Icon name={item.icon} size="sm" />{/if}
  <span class="flex min-w-0 flex-col">
    <span>{item.label}</span>
    {#if item.disabledReason}<span class="small-info">{item.disabledReason}</span>{/if}
  </span>
{/snippet}

{#if items.length}
  <DropdownMenu.Root bind:open>
    <DropdownMenu.Trigger id={id ?? undefined} bind:ref={trigger}>
      {#snippet child({ props })}
        <Button type="button" {...restProps} {...props} {variant} {icon} text={label} />
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal to={popupTarget(trigger)}>
      <DropdownMenu.Content
        class={cn(POPUP_CLASS, 'p-xs min-w-[12rem]')}
        align="end"
        sideOffset={4}
        collisionPadding={8}
        preventScroll={false}
        aria-label={label}>
        {#each items as item (item.id)}
          <DropdownMenu.Item
            onSelect={(event) => handleSelect(event, item)}
            data-testid={item.testId}
            class={cn(
              'gap-sm px-sm py-xs min-h-touch data-highlighted:bg-base-300 flex cursor-pointer items-center rounded-md outline-none',
              item.destructive && 'text-error',
              item.disabledReason && 'text-secondary cursor-not-allowed'
            )}>
            {#snippet child({ props })}
              {#if item.href && !item.disabledReason}
                <a {...props} href={item.href}>{@render content(item)}</a>
              {:else}
                <div {...props} aria-disabled={item.disabledReason ? 'true' : undefined}>{@render content(item)}</div>
              {/if}
            {/snippet}
          </DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}
