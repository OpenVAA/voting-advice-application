<!--@component

# Action menu

A “…” button that opens a menu of actions, for a table row, a heading or the actions a narrow page has no room for.

- The menu is worked with the arrow keys, the first letters of its items, Enter and Escape. When it closes, focus returns to the button.
- A disabled action stays in the menu with the reason below its label. It takes the focus like the others, and pressing it does nothing.

### Properties

- `label`: the name of the button, unique on the page where there are several menus, such as `t('…', { question })`.
- `items`: the actions, as `ActionItem`: `label`, `icon`, `href` (with `reload`) or `onSelect`, `disabled`, `disabledReason`, `danger`, `separated` and `testId`.
- `showLabel`: whether the button shows its label instead of the “…”. Default: `false`
- `id`, `data-testid`: set on the button.

### Usage

```tsx
<ActionMenu
  label={t('adminApp.questions.actions.menu', { question: name })}
  items={[
    { label: t('common.edit'), icon: 'create', href },
    { label: t('common.delete'), icon: 'trash', danger: true, separated: true, onSelect: askToDelete }
  ]} />
```
-->

<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import { tick } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { createPopup, POPUP_CLASS, POPUP_CONTENT_PROPS, POPUP_ITEM_CLASS, popupTarget } from '../popup';
  import type { ActionItem, ActionMenuProps } from './ActionMenu.type';

  let { label, items, showLabel = false, id, 'data-testid': testId }: ActionMenuProps = $props();

  const popup = createPopup();

  /** Close the menu and give the focus back before the action runs: a dialog it opens returns the focus to where it was. */
  async function run(onSelect: () => void): Promise<void> {
    popup.open = false;
    await tick();
    popup.trigger?.focus();
    onSelect();
  }
</script>

{#snippet content({ label, icon, disabled, disabledReason }: ActionItem)}
  <span class="inline-flex w-20 shrink-0">
    {#if icon}<Icon name={icon} size="sm" />{/if}
  </span>
  <span class="flex flex-col">
    {label}
    {#if disabled && disabledReason}<span class="small-info">{disabledReason}</span>{/if}
  </span>
{/snippet}

<DropdownMenu.Root bind:open={popup.open}>
  <DropdownMenu.Trigger
    bind:ref={popup.trigger}
    {id}
    type="button"
    class={cn(
      'btn btn-ghost min-h-touch min-w-touch data-[state=open]:bg-base-300 h-auto shrink-0',
      showLabel ? 'text-primary flex-nowrap gap-6' : 'text-neutral w-touch px-0'
    )}
    aria-label={showLabel ? undefined : label}
    title={showLabel ? undefined : label}
    data-testid={testId}>
    {#if showLabel}{label}<Icon name="expand" size="sm" />{:else}<Icon name="more" />{/if}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal to={popupTarget(popup.trigger)}>
    <DropdownMenu.Content class="{POPUP_CLASS} p-xs min-w-[12rem]" align="end" {...POPUP_CONTENT_PROPS}>
      {#each items as item (item.label)}
        {#if item.separated}<DropdownMenu.Separator class="bg-base-300 my-xs mx-sm h-px" />{/if}
        <DropdownMenu.Item
          class={cn(
            POPUP_ITEM_CLASS,
            item.danger && 'text-warning',
            item.disabled && 'text-secondary cursor-default',
            'no-underline'
          )}
          onSelect={(event) => {
            if (item.disabled) return event.preventDefault();
            if (item.onSelect) void run(item.onSelect);
          }}
          data-testid={item.testId}>
          {#snippet child({ props })}
            {#if item.href && !item.disabled}
              <a {...props} href={item.href} data-sveltekit-reload={item.reload ? '' : undefined}
                >{@render content(item)}</a>
            {:else}
              <div {...props} aria-disabled={item.disabled ? 'true' : undefined}>{@render content(item)}</div>
            {/if}
          {/snippet}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
