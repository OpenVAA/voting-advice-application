<!--@component

# Column picker

The button at the end of a table's header row that opens the choice of the columns to show. It carries the number of columns whose choice differs from the table's own.
-->

<script lang="ts">
  import { Popover } from 'bits-ui';
  import { Icon } from '#lib/components/icon/index.ts';
  import { InfoBadge } from '#lib/components/infoBadge/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { closeOnEscape, POPUP_CLASS, POPUP_CONTENT_PROPS, popupTarget } from '../popup';
  import type { ColumnPickerProps } from './ColumnPicker.type';

  let { columns, changes, onPick, onReset, testId }: ColumnPickerProps = $props();

  const { t } = getAppContext();

  let open = $state(false);
  let trigger = $state<HTMLElement | null>(null);
  closeOnEscape(
    () => open,
    () => {
      open = false;
      trigger?.focus();
    }
  );
</script>

<Popover.Root bind:open>
  <Popover.Trigger
    bind:ref={trigger}
    class="btn btn-ghost min-h-touch w-touch text-neutral data-[state=open]:bg-base-300 relative h-auto px-0"
    aria-label={t('adminApp.components.table.columns.choose')}
    title={t('adminApp.components.table.columns.choose')}
    data-testid={testId}>
    <Icon name="settings" size="sm" />
    {#if changes}<InfoBadge
        text={changes}
        class="absolute -end-4 top-0"
        data-testid={testId && `${testId}-badge`} />{/if}
  </Popover.Trigger>
  <Popover.Portal to={popupTarget(trigger)}>
    <Popover.Content
      class="{POPUP_CLASS} p-xs flex max-h-[var(--bits-popover-content-available-height)] w-[17rem] flex-col overflow-y-auto"
      align="end"
      aria-label={t('adminApp.components.table.columns.choose')}
      {...POPUP_CONTENT_PROPS}>
      <fieldset class="m-0 min-w-0 border-0 p-0">
        <legend class="small-info px-xs">{t('adminApp.components.table.columns.show')}</legend>
        {#each columns as { id, header, on } (id)}
          <label class="min-h-touch px-xs hover:bg-base-200 flex cursor-pointer items-center gap-10 rounded-md">
            <input
              type="checkbox"
              class="checkbox checkbox-primary checkbox-sm"
              checked={on}
              onchange={(event) => onPick(id, event.currentTarget.checked)}
              data-testid={testId && `${testId}-${id}`} />
            {header}
          </label>
        {/each}
      </fieldset>
      {#if changes}
        <button
          type="button"
          class="min-h-touch px-xs text-primary cursor-pointer text-start font-bold"
          onclick={onReset}
          data-testid={testId && `${testId}-reset`}>{t('adminApp.components.table.columns.reset')}</button>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
