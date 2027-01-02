<!--@component

# Filter bar

The row above an Admin App list: how many rows there are and the search at the end, with the filters in use as links below it.

- The search is a GET form. It is applied while the user types and on Enter, and keeps the filters in use.
- A filter whose column is in view is chosen from that column's header, in the `AdminTable`. The others are in the form that the Filters button opens, which has every choice in it, so that none is lost where a column is out of view. The button carries the number of filters in use.
- In that form a field with more than 20 options, or one that takes several, is a `Picker`, searched by typing; one with fewer is a native select. A field whose options depend on another's choice follows it before the form is applied. A chosen value that is no longer offered goes back to any.
- Each filter in use is a link that removes it alone. Clear filters removes them all, and keeps the search.
- A changed search or filter starts at the first page. Focus stays where it is.

### Properties

- `fields`: the fields: a `search` with `name`, `value` and optionally `label` and `placeholder`, or a `select` with `name`, `value`, `label`, `options` and optionally `defaultValue` and `multiple`.
- `kept`: parameters that are not fields and that every address keeps, such as the chosen tab.
- `href`: the address of the list for a set of parameters.
- `count`: the sentence that says how many rows there are.
- `inColumns`: the names of the fields that a column header in view offers.
- `replacement`: shown in place of the count, the button and the search, such as the actions on the selected rows.
- `testIdPrefix`: the start of the `data-testid`s: `-total` for the count, `-search` for the search form, `-search-input` and `-filter-{name}` for the controls, `-filters-open` for the Filters button, `-filters` for its form, `-filters-apply`, `-filters-clear` and `-filters-active`.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<FilterBar
  testIdPrefix="admin-elections"
  count={t('adminApp.elections.total', { total })}
  fields={[
    { type: 'search', name: 'q', value: query.q },
    { type: 'select', name: 'status', label: t('adminApp.elections.status'), value: query.status, options }
  ]}
  href={(params) => QUERY.href(page.url.pathname, QUERY.parse(params))} />
```
-->

<script lang="ts">
  import { Popover } from 'bits-ui';
  import { onDestroy } from 'svelte';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { InfoBadge } from '#lib/components/infoBadge/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { goto } from '$app/navigation';
  import {
    appliedValues,
    hrefWith,
    isFieldApplied,
    joinValues,
    MAX_LISTED_OPTIONS,
    optionsOf,
    valuesOf
  } from './filterFields';
  import { closeOnEscape, POPUP_CLASS, POPUP_CONTENT_PROPS, popupTarget } from '../popup';
  import type { FilterBarProps, SearchFilterField, SelectFilterField } from './FilterBar.type';

  /** How long after the last key the search is applied, in milliseconds. */
  const SEARCH_DELAY = 400;

  let { fields, kept, href, count, inColumns = [], replacement, testIdPrefix, ...restProps }: FilterBarProps = $props();

  const { t } = getAppContext();

  const filters = $derived({ fields, kept, href });
  const search = $derived(fields.find((field): field is SearchFilterField => field.type === 'search'));
  const selects = $derived(fields.filter((field): field is SelectFilterField => field.type === 'select'));

  // Compared as text, so that a reload that applies the same values keeps what is being chosen.
  const appliedKey = $derived(JSON.stringify(appliedValues(fields)));
  /** The values in the form, applied or not. */
  let chosen: Record<string, string> = $derived(JSON.parse(appliedKey));

  const active = $derived(
    selects.filter(isFieldApplied).flatMap((field) => {
      const options = optionsOf(field, appliedValues(fields));
      const values = valuesOf(field);
      return values.map((value) => {
        const label = options.find((option) => option.value === value)?.label;
        return {
          key: `${field.name}:${value}`,
          text: label ? t('adminApp.common.filters.value', { field: field.label, value: label }) : field.label,
          href: hrefWith(filters, { [field.name]: joinValues(values.filter((other) => other !== value)) })
        };
      });
    })
  );
  const clearHref = $derived(hrefWith(filters, Object.fromEntries(selects.map(({ name }) => [name, '']))));
  const hasButton = $derived(selects.some(({ name }) => !inColumns.includes(name)));

  let open = $state(false);
  let trigger = $state<HTMLElement | null>(null);
  closeOnEscape(
    () => open,
    () => close()
  );

  function close(): void {
    open = false;
    trigger?.focus();
  }

  function choose(name: string, value: string): void {
    chosen = { ...chosen, [name]: value };
  }

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    const given = searchParamsOf(event.currentTarget);
    close();
    goto(hrefWith(filters, Object.fromEntries(selects.map(({ name }) => [name, joinValues(given.getAll(name))]))), {
      reset: false
    });
  }

  ////////////////////////////////////////////////////////////////////
  // Search
  ////////////////////////////////////////////////////////////////////

  let timer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(timer));

  let typed = '';
  /** The last search sent, whose answer must not replace what has been typed since. */
  let sent: string | undefined;
  const searchText = $derived.by(() => {
    const applied = search?.value ?? '';
    return applied === sent?.trim() ? typed : applied;
  });

  function handleSearchInput(event: Event & { currentTarget: HTMLInputElement }): void {
    typed = event.currentTarget.value;
    clearTimeout(timer);
    timer = setTimeout(applySearch, SEARCH_DELAY);
  }

  function handleSearch(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    typed = searchParamsOf(event.currentTarget).get(search!.name) ?? '';
    applySearch();
  }

  function applySearch(): void {
    clearTimeout(timer);
    if (!search || typed.trim() === (search.value ?? '')) return;
    sent = typed;
    goto(hrefWith(filters, { [search.name]: typed }), { reset: false, replaceState: true });
  }
</script>

{#snippet select(field: SelectFilterField)}
  {@const options = optionsOf(field, chosen)}
  {@const values = valuesOf(field, chosen[field.name]).filter((value) =>
    options.some((option) => option.value === value)
  )}
  {@const testId = field.testId ?? `${testIdPrefix}-filter-${field.name}`}
  {#if field.multiple}
    <Picker
      type="multiple"
      label={field.label}
      name={field.name}
      {options}
      value={values}
      placeholder={t('adminApp.common.filters.any')}
      onChange={(next: Array<string>) => choose(field.name, joinValues(next))}
      inputTestId={testId} />
  {:else if options.length > MAX_LISTED_OPTIONS}
    <Picker
      label={field.label}
      name={field.name}
      {options}
      value={values[0] ?? ''}
      required={field.defaultValue !== undefined}
      placeholder={t('adminApp.common.filters.any')}
      onChange={(next: string) => choose(field.name, next)}
      inputTestId={testId} />
  {:else}
    <FormField
      type="select"
      label={field.label}
      name={field.name}
      value={values[0] || field.defaultValue || ''}
      onchange={(event) => choose(field.name, event.currentTarget.value)}
      data-testid={testId}>
      {#if field.defaultValue === undefined}
        <option value="">{t('adminApp.common.filters.any')}</option>
      {/if}
      {#each options as option (option.value)}
        <option value={option.value} disabled={option.disabled}>{option.label}</option>
      {/each}
    </FormField>
  {/if}
{/snippet}

<div {...concatClass(restProps, 'page-wide flex flex-col gap-xs')} data-keep-focus-on-nav>
  {#if replacement}
    {@render replacement()}
  {:else}
    <div class="gap-x-sm gap-y-xs flex min-h-60 flex-wrap items-center justify-end">
      <p class="small-info my-0 me-auto" role="status" data-testid={count ? `${testIdPrefix}-total` : undefined}>
        {count}
      </p>
      {#if hasButton}
        <Popover.Root bind:open>
          <Popover.Trigger
            bind:ref={trigger}
            class="btn btn-ghost min-h-touch text-primary data-[state=open]:bg-base-300 relative h-auto flex-nowrap gap-6"
            data-testid="{testIdPrefix}-filters-open">
            <Icon name="filter" size="sm" />
            {t('adminApp.common.filters.label')}
            {#if active.length}<InfoBadge text={active.length} />{/if}
          </Popover.Trigger>
          <Popover.Portal to={popupTarget(trigger)}>
            <Popover.Content
              class="{POPUP_CLASS} p-md max-h-[var(--bits-popover-content-available-height)] w-[22rem] overflow-y-auto"
              align="end"
              aria-label={t('adminApp.common.filters.label')}
              {...POPUP_CONTENT_PROPS}>
              <form class="gap-sm flex flex-col" onsubmit={handleSubmit} data-testid="{testIdPrefix}-filters">
                {#each selects as field (field.name)}
                  {@render select(field)}
                {/each}
                <Button
                  type="submit"
                  variant="prominent"
                  text={t('adminApp.common.filters.apply')}
                  data-testid="{testIdPrefix}-filters-apply" />
              </form>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      {/if}
      {#if search}
        <form
          method="GET"
          role="search"
          class="min-w-0 grow basis-[12rem] sm:max-w-[20rem]"
          onsubmit={handleSearch}
          data-testid="{testIdPrefix}-search">
          {#each Object.entries({ ...appliedValues(selects), ...kept }) as [name, value] (name)}
            {#if value}<input type="hidden" {name} {value} />{/if}
          {/each}
          <label class="input vaa-control-edge min-h-touch flex w-full items-center gap-6">
            <Icon name="search" size="sm" class="text-secondary" />
            <span class="sr-only">{search.label ?? t('adminApp.common.search.label')}</span>
            <input
              type="search"
              class="min-w-0 grow"
              name={search.name}
              value={searchText}
              placeholder={search.placeholder ?? t('adminApp.common.search.label')}
              oninput={handleSearchInput}
              data-testid={search.testId ?? `${testIdPrefix}-search-input`} />
          </label>
        </form>
      {/if}
    </div>
  {/if}

  {#if active.length}
    <div class="flex flex-wrap items-center gap-6">
      <ul
        class="m-0 flex list-none flex-wrap gap-6 p-0"
        aria-label={t('adminApp.common.filters.active')}
        data-testid="{testIdPrefix}-filters-active">
        {#each active as filter (filter.key)}
          <li class="max-w-full">
            <a
              href={filter.href}
              data-sveltekit-reset="false"
              class="bg-base-300 px-sm min-h-touch flex items-center gap-4 rounded-full text-sm"
              aria-label={t('adminApp.common.filters.remove', { filter: filter.text })}>
              <span class="min-w-0 break-words">{filter.text}</span>
              <Icon name="close" size="sm" class="text-primary" />
            </a>
          </li>
        {/each}
      </ul>
      <Button
        href={clearHref}
        data-sveltekit-reset={false}
        text={t('adminApp.common.filters.clear')}
        data-testid="{testIdPrefix}-filters-clear" />
    </div>
  {/if}
</div>
