<!--@component

# Import change table

The field-level changes of one row of an import's preview.

- A visually hidden caption names the row; each change is one row whose header is the field's label, a localized value one row per locale.
- An update has the columns Field, Now and After import; a create has Field and Value and lists every value it sets.
- Text is shown verbatim and keeps its line breaks, a localized text marked with its language; numbers are written in the UI locale; booleans as Yes and No, and a value the description names, such as a status, by its name; a list of texts, such as external ids, with commas; objects and other lists as code.
- An empty stored value and a cleared value are marked in words.
- It is a plain table and not an `AdminTable`, whose own named scroll region and measuring would be repeated in every row of a preview that already scrolls and can hold hundreds of rows.

### Properties

- `changes`: the row's changes.
- `mode`: `create` or `update`.
- `name`: the row's name, for the caption.
- `kind`: the row's kind, which its fields are labelled for.
- `description`: the import.
- Any valid attributes of a `<table>` element.

### Usage

```tsx
<ImportChangeTable changes={row.changes} mode="update" name="Taxes" kind="question" {description} />
```
-->

<script lang="ts">
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { changeLabel } from '../importMessages';
  import type { FieldChange } from '../fieldChanges';
  import type { ImportChangeTableProps } from './ImportChangeTable.type';

  let { changes, mode, name, kind, description, ...restProps }: ImportChangeTableProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const localeNames = $derived(projectLocaleNames(ctx.locale));

  const numberFormat = $derived(new Intl.NumberFormat(ctx.locale));

  /** One value as the table shows it; `lang` names the language of a localized text. */
  type Shown = { as: 'marker' | 'text' | 'code'; text: string; lang?: string };

  /** A field's label. */
  function label(change: FieldChange): string {
    return changeLabel(change, { t, locale: ctx.locale, localeNames, description, kind });
  }

  /** A value with nothing in it. */
  function isEmpty(value: unknown): boolean {
    return value === undefined || value === null || value === '';
  }

  /** A value of a change, the side after the import marked when it clears the value. */
  function shown(change: FieldChange, value: unknown, after: boolean): Shown {
    if (after && change.cleared) return { as: 'marker', text: t('adminApp.import.changes.cleared') };
    if (isEmpty(value)) return { as: 'marker', text: t('adminApp.import.changes.empty') };
    const named = description.texts.valueLabel?.(change.ref, value);
    if (named) return { as: 'text', text: t(named) };
    if (typeof value === 'boolean')
      return { as: 'text', text: t(value ? 'adminApp.import.changes.true' : 'adminApp.import.changes.false') };
    if (typeof value === 'number') return { as: 'text', text: numberFormat.format(value) };
    if (typeof value === 'string')
      return { as: 'text', text: value, lang: 'locale' in change.ref ? change.ref.locale : undefined };
    if (Array.isArray(value) && value.every((item) => typeof item === 'string'))
      return { as: 'text', text: new Intl.ListFormat(ctx.locale, { style: 'short', type: 'unit' }).format(value) };
    return { as: 'code', text: Array.isArray(value) ? JSON.stringify(value) : JSON.stringify(value, null, 2) };
  }
</script>

{#snippet cell(value: Shown)}
  <td>
    {#if value.as === 'marker'}
      <span class="text-secondary">{value.text}</span>
    {:else if value.as === 'code'}
      <code class="wrap-anywhere whitespace-pre-wrap">{value.text}</code>
    {:else}
      <span lang={value.lang} class="wrap-anywhere whitespace-pre-line">{value.text}</span>
    {/if}
  </td>
{/snippet}

<table {...concatClass(restProps, 'table')} data-testid="admin-import-changes">
  <caption class="sr-only">{t('adminApp.import.changes.caption', { name })}</caption>
  <thead class="text-base-content">
    <tr>
      <th scope="col">{t('adminApp.import.changes.field')}</th>
      {#if mode === 'update'}
        <th scope="col">{t('adminApp.import.changes.before')}</th>
        <th scope="col">{t('adminApp.import.changes.after')}</th>
      {:else}
        <th scope="col">{t('adminApp.import.changes.value')}</th>
      {/if}
    </tr>
  </thead>
  <tbody>
    {#each changes as change, index (index)}
      <tr>
        <th scope="row">{label(change)}</th>
        {#if mode === 'update'}
          {@render cell(shown(change, change.before, false))}
        {/if}
        {@render cell(shown(change, change.after, true))}
      </tr>
    {/each}
  </tbody>
</table>
