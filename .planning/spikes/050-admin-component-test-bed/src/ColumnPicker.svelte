<!--@component The button at the end of a table's header row that chooses which columns are shown. -->
<script lang="ts">
  import { Popover } from 'bits-ui';
  import { POPUP_CLASS, POPUP_CONTENT_PROPS } from '#lib/admin/components/popup/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';

  let {
    columns, changed, onPick, onReset
  }: {
    /** `cramped`: chosen, but the table is too narrow to show it. */
    columns: Array<{ id: string; header: string; on: boolean; cramped: boolean }>;
    changed: boolean;
    onPick: (id: string, on: boolean) => void;
    onReset: () => void;
  } = $props();
</script>

<Popover.Root>
  <Popover.Trigger class="more" aria-label="Choose columns" title="Choose columns"><Icon name="settings" size="sm" /></Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="{POPUP_CLASS} column-menu" align="end" aria-label="Choose columns" {...POPUP_CONTENT_PROPS}>
      <fieldset>
        <legend>Show columns</legend>
        {#each columns as c (c.id)}
          <label><input type="checkbox" class="checkbox checkbox-primary checkbox-sm" checked={c.on} onchange={(e) => onPick(c.id, e.currentTarget.checked)} /><span>{c.header}</span>{#if c.cramped}<small>No room now</small>{/if}</label>
        {/each}
      </fieldset>
      {#if changed}<button class="clear" onclick={onReset}>Back to the usual columns</button>{/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
