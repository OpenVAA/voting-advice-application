<!--@component The "…" button with a menu of actions. -->
<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import { POPUP_CLASS, POPUP_CONTENT_PROPS, POPUP_ITEM_CLASS } from '#lib/admin/components/popup/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import type { Item } from './types';

  let { label, items, worded = false }: { label: string; items: Array<Item>; worded?: boolean } = $props();
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="more {worded ? 'worded' : ''}" aria-label={worded ? undefined : label} title={worded ? undefined : label}>
    {#if worded}{label}<span class="caret" aria-hidden="true"></span>{:else}
    <svg viewBox="0 0 24 24" width="20" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>{/if}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="{POPUP_CLASS} p-xs min-w-[12rem]" align="end" {...POPUP_CONTENT_PROPS}>
      {#each items as item (item.label)}
        {#if item.line}<DropdownMenu.Separator class="menu-line" />{/if}
        <DropdownMenu.Item class="{POPUP_ITEM_CLASS} menu-item {item.danger ? 'text-warning' : ''}" disabled={item.disabled} onSelect={item.run}>
          <span class="menu-icon">{#if item.icon}<Icon name={item.icon} size="sm" />{/if}</span>
          {item.label}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
