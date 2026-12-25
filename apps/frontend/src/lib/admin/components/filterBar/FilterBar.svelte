<!--@component

# Filter bar

The search and the filters of an Admin App list as one form, with the ones in use listed below it.

- It is a GET form, which works without JavaScript; with it, it navigates without reloading the page. A changed filter starts at the first page.
- A field with more than 20 options is a `Picker`, searched by typing; one with fewer is a native select.
- A field whose options depend on another's choice follows it before the form is applied. A chosen value that is no longer offered goes back to any.
- Each filter in use is a link that removes it alone. Clear filters removes them all.

### Properties

- `fields`: the fields: a `search` with `name`, `value` and optionally `label` and `placeholder`, or a `select` with `name`, `value`, `label`, `options` and optionally `defaultValue`.
- `kept`: parameters that are not fields and that every address keeps, such as the chosen tab.
- `href`: the address of the list for the parameters of a submitted form.
- `testIdPrefix`: the start of the `data-testid`s: `-filters` for the form, `-search-input` and `-filter-{name}` for the controls, `-filters-apply`, `-filters-clear` and `-filters-active`.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<FilterBar
  testIdPrefix="admin-elections"
  fields={[
    { type: 'search', name: 'q', value: query.q },
    { type: 'select', name: 'status', label: t('adminApp.elections.status'), value: query.status, options }
  ]}
  href={(params) => QUERY.href(page.url.pathname, QUERY.parse(params))} />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { goto } from '$app/navigation';
  import { isFieldApplied } from './filterFields';
  import type { PickerOption } from '../picker';
  import type { FilterBarProps, FilterField, SelectFilterField } from './FilterBar.type';

  /** The most options a native select lists. */
  const MAX_SELECT_OPTIONS = 20;

  let { fields, kept = {}, href, testIdPrefix, ...restProps }: FilterBarProps = $props();

  const { t } = getAppContext();

  // Compared as text, so that a reload that applies the same values keeps what is being typed.
  const appliedKey = $derived(JSON.stringify(fields.map(({ name, value }) => [name, value ?? ''])));
  /** The values in the controls, applied or not. */
  let chosen: Record<string, string> = $derived(Object.fromEntries(JSON.parse(appliedKey)));

  const active = $derived(
    fields.filter(isFieldApplied).map((field) => ({ name: field.name, text: textOf(field), href: hrefWithout(field) }))
  );

  function choose(name: string, value: string): void {
    chosen = { ...chosen, [name]: value };
  }

  function labelOf(field: FilterField): string {
    return field.label ?? t('adminApp.common.search.label');
  }

  function optionsOf(field: SelectFilterField, values: Record<string, string>): ReadonlyArray<PickerOption> {
    return typeof field.options === 'function' ? field.options(values) : field.options;
  }

  /** A field and its applied value as text. */
  function textOf(field: FilterField): string {
    if (field.type === 'search') return withValue(labelOf(field), field.value ?? '');
    const applied = Object.fromEntries(fields.map(({ name, value }) => [name, value ?? '']));
    const option = optionsOf(field, applied).find(({ value }) => value === field.value);
    return option ? withValue(field.label, option.label) : field.label;
  }

  function withValue(field: string, value: string): string {
    return t('adminApp.common.filters.value', { field, value });
  }

  /** The address without the field's value. */
  function hrefWithout(removed: FilterField): string {
    const params = new URLSearchParams(kept);
    for (const { name, value } of fields) if (name !== removed.name && value) params.set(name, value);
    return href(params);
  }

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    goto(href(searchParamsOf(event.currentTarget)), { reset: false });
  }
</script>

{#snippet select(field: SelectFilterField)}
  {@const options = optionsOf(field, chosen)}
  {@const value = options.some((option) => option.value === chosen[field.name]) ? chosen[field.name] : ''}
  {@const testId = field.testId ?? `${testIdPrefix}-filter-${field.name}`}
  {#if options.length > MAX_SELECT_OPTIONS}
    <Picker
      label={field.label}
      name={field.name}
      {options}
      {value}
      required={field.defaultValue !== undefined}
      placeholder={t('adminApp.common.filters.any')}
      onChange={(next: string) => choose(field.name, next)}
      class="min-w-[14rem]"
      inputTestId={testId} />
  {:else}
    <FormField
      type="select"
      label={field.label}
      name={field.name}
      value={value || field.defaultValue || ''}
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

<div {...concatClass(restProps, 'flex flex-col gap-sm')}>
  <form
    method="GET"
    role="search"
    aria-label={t('adminApp.common.filters.label')}
    class="gap-sm flex flex-wrap items-end"
    onsubmit={handleSubmit}
    data-testid="{testIdPrefix}-filters">
    {#each Object.entries(kept) as [name, value] (name)}
      <input type="hidden" {name} {value} />
    {/each}
    {#each fields as field (field.name)}
      {#if field.type === 'search'}
        <FormField
          type="search"
          label={labelOf(field)}
          name={field.name}
          value={chosen[field.name]}
          oninput={(event) => choose(field.name, event.currentTarget.value)}
          placeholder={field.placeholder}
          containerProps={{ class: 'grow' }}
          data-testid={field.testId ?? `${testIdPrefix}-search-input`} />
      {:else}
        {@render select(field)}
      {/if}
    {/each}
    <Button
      type="submit"
      variant="prominent"
      class="w-auto"
      text={t('adminApp.common.filters.apply')}
      data-testid="{testIdPrefix}-filters-apply" />
    {#if active.length}
      <Button
        href={href(new URLSearchParams(kept))}
        text={t('adminApp.common.filters.clear')}
        class="w-auto"
        data-testid="{testIdPrefix}-filters-clear" />
    {/if}
  </form>

  {#if active.length}
    <ul
      class="gap-xs m-0 flex list-none flex-wrap p-0"
      aria-label={t('adminApp.common.filters.active')}
      data-testid="{testIdPrefix}-filters-active">
      {#each active as filter (filter.name)}
        <li class="max-w-full">
          <a
            href={filter.href}
            class="bg-base-300 ps-sm min-h-touch gap-xs pe-xs flex items-center rounded-lg"
            aria-label={t('adminApp.common.filters.remove', { filter: filter.text })}>
            <span class="min-w-0 break-words">{filter.text}</span>
            <Icon name="close" size="sm" class="text-primary" />
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>
