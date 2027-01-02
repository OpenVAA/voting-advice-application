<!--@component

# Column menu

A column's header as a button that opens what can be done with the column: the two directions to sort by, and the values to show only. Each is a link to the list as it would then be, and the one in use leads back.

The header is marked with an arrow while the list is sorted by the column, and with a funnel while it is filtered by it. A filter with more than 20 options is a `Picker`.

### Properties

See `ColumnMenu.type.ts`.

### Usage

```tsx
<ColumnMenu
  header={column.header}
  sort={{ current: 'ascending', as: 'text', href: (direction) => hrefOf(direction) }}
  filter={{ field, filters }}
  testId="admin-elections-name-open" />
```
-->

<script lang="ts">
  import { Popover } from 'bits-ui';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { goto } from '$app/navigation';
  import {
    appliedValues,
    hrefWith,
    isFieldApplied,
    joinValues,
    MAX_LISTED_OPTIONS,
    optionsOf,
    valuesOf
  } from '../filterBar/filterFields';
  import { Picker } from '../picker';
  import { createPopup, POPUP_CLASS, POPUP_CONTENT_PROPS, POPUP_SCROLL_CLASS, popupTarget } from '../popup';
  import type { ListSort } from '#lib/admin/utils/listQuery.ts';
  import type { ColumnMenuProps } from './ColumnMenu.type';

  let { header, sort, filter, testId }: ColumnMenuProps = $props();

  const { t } = getAppContext();

  const SORT_TEXTS = {
    text: 'adminApp.components.table.sortText',
    number: 'adminApp.components.table.sortNumber',
    date: 'adminApp.components.table.sortDate'
  } as const;
  const DIRECTIONS: ReadonlyArray<ListSort['direction']> = ['ascending', 'descending'];
  const LINK_CLASS =
    'min-h-touch px-xs hover:bg-base-200 focus-visible:outline-primary flex items-center gap-8 rounded-md no-underline focus-visible:outline-2';

  const popup = createPopup();

  const field = $derived(filter?.field);
  const options = $derived(field ? optionsOf(field, appliedValues(filter!.filters.fields)) : []);
  const values = $derived(field ? valuesOf(field) : []);
  const filtered = $derived(!!field && isFieldApplied(field));

  /** The address with a value chosen, or no longer chosen. */
  function hrefOf(value: string): string {
    const on = values.includes(value);
    const next = field!.multiple
      ? on
        ? values.filter((other) => other !== value)
        : [...values, value]
      : on && field!.defaultValue === undefined
        ? []
        : [value];
    return hrefWith(filter!.filters, { [field!.name]: joinValues(next) });
  }

  function handlePick(next: string | Array<string>): void {
    if (!field?.multiple) popup.close();
    goto(hrefWith(filter!.filters, { [field!.name]: typeof next === 'string' ? next : joinValues(next) }), {
      reset: false
    });
  }
</script>

<Popover.Root bind:open={popup.open}>
  <Popover.Trigger
    bind:ref={popup.trigger}
    class={cn(
      'min-h-touch hover:bg-base-200 data-[state=open]:bg-base-300 -mx-6 inline-flex cursor-pointer items-center gap-4 rounded-md px-6 text-sm font-bold',
      (sort?.current || filtered) && 'text-primary'
    )}
    data-testid={testId}>
    {header}
    {#if sort?.current}<Icon name={sort.current === 'ascending' ? 'moveUp' : 'moveDown'} size="sm" />{/if}
    {#if filtered}
      <Icon name="filter" size="sm" />
      <span class="sr-only">({t('adminApp.components.table.filtered')})</span>
    {/if}
    <Icon name="expand" size="sm" class="text-secondary" />
  </Popover.Trigger>
  <Popover.Portal to={popupTarget(popup.trigger)}>
    <Popover.Content
      class="{POPUP_CLASS} {POPUP_SCROLL_CLASS} p-xs flex w-[17rem] flex-col gap-4"
      align="start"
      aria-label={header}
      data-keep-focus-on-nav
      data-testid={testId && `${testId}-menu`}
      {...POPUP_CONTENT_PROPS}>
      {#if sort}
        <div role="group" aria-label={t('adminApp.components.table.sortBy', { column: header })}>
          {#each DIRECTIONS as direction (direction)}
            {@const on = sort.current === direction}
            <a
              href={sort.href(on ? undefined : direction)}
              data-sveltekit-reset="false"
              class={cn(LINK_CLASS, on && 'text-primary font-bold')}
              aria-current={on ? 'true' : undefined}
              onclick={popup.close}>
              <Icon name={direction === 'ascending' ? 'moveUp' : 'moveDown'} size="sm" />
              {t(`${SORT_TEXTS[sort.as ?? 'text']}.${direction}`)}
            </a>
          {/each}
        </div>
      {/if}
      {#if field}
        {#if sort}<hr class="border-base-300 mx-xs" />{/if}
        {#if options.length > MAX_LISTED_OPTIONS}
          <div class="p-xs">
            {#if field.multiple}
              <Picker
                type="multiple"
                label={t('adminApp.components.table.showOnly')}
                {options}
                value={values}
                onChange={handlePick} />
            {:else}
              <Picker
                label={t('adminApp.components.table.showOnly')}
                {options}
                value={values[0] ?? ''}
                onChange={handlePick} />
            {/if}
          </div>
        {:else}
          <div role="group" aria-label={t('adminApp.components.table.showOnly')}>
            <p class="small-info px-xs m-0" aria-hidden="true">{t('adminApp.components.table.showOnly')}</p>
            {#each options as { value, label, count } (value)}
              {@const on = values.includes(value)}
              <a
                href={hrefOf(value)}
                data-sveltekit-reset="false"
                class={LINK_CLASS}
                aria-current={on ? 'true' : undefined}
                onclick={field.multiple ? undefined : popup.close}>
                <span
                  class={cn(
                    'flex size-20 shrink-0 items-center justify-center border',
                    field.multiple ? 'rounded-sm' : 'rounded-full',
                    on ? 'bg-primary border-primary text-primary-content' : 'border-secondary'
                  )}
                  aria-hidden="true">
                  {#if on}<Icon name="check" size="sm" class="text-primary-content" />{/if}
                </span>
                <span class="grow break-words">{label}</span>
                {#if count !== undefined}<span class="small-info">{count}</span>{/if}
              </a>
            {/each}
          </div>
        {/if}
        {#if filtered}
          <a
            href={hrefWith(filter!.filters, { [field.name]: '' })}
            data-sveltekit-reset="false"
            class="{LINK_CLASS} text-primary font-bold"
            onclick={popup.close}>{t('adminApp.components.table.showAll')}</a>
        {/if}
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
