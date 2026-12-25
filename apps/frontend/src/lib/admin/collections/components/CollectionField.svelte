<!--@component

# Collection field

The control of one field of a described collection, chosen by the field's type. Every control posts its value under `name` as `parseCollectionForm` reads it, and tells the form of a change by an `input` or `change` event.

### Properties

- `id`: the start of the control's ids.
- `name`: the field's key.
- `field`, `words`: the field in the interchange format, and its words in the collection's description.
- `initial`: the value the control is filled with when it is mounted.
- `options`: for a reference, the rows it can name.
- `locales`: for a localized text, the project's locales, the default first.
- `error`, `errorInDark`: what is wrong with the value, and for a colour whether it is about the dark one.
- `data-testid`: the test id of the control.

### Usage

```tsx
<CollectionField id="name" name="name" {field} {words} initial={row.name} {locales} data-testid="admin-elections-field-name" />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { ColorField } from '#lib/admin/components/colorField/index.ts';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { choiceValuesOf, isRequired } from '../collectionDescription';
  import type { CollectionFieldProps } from './CollectionField.type';

  let {
    id,
    name,
    field,
    words,
    initial,
    options = [],
    locales,
    error,
    errorInDark = false,
    'data-testid': testId
  }: CollectionFieldProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const shared = $derived({ id, label: t(words.label), hint: words.hint && t(words.hint), error });
  const required = $derived(isRequired(field));
  const text = $derived(typeof initial === 'string' || typeof initial === 'number' ? String(initial) : '');

  /** The values of a control that holds a list. */
  let selected = $state<Array<string>>(untrack(() => (Array.isArray(initial) ? initial.map(String) : [])));
</script>

{#if field.type === 'localized'}
  <LocalizedField
    {...shared}
    {name}
    {locales}
    values={(initial ?? {}) as Record<string, string>}
    multiline={words.multiline}
    {required}
    maxlength={words.maxLength}
    testIdPrefix={testId} />
{:else if field.type === 'choiceList'}
  <CheckboxGroup
    {id}
    legend={shared.label}
    hint={shared.hint}
    {error}
    {name}
    options={choiceValuesOf(field).map((value, index) => ({
      value,
      label: t(words.options![value]),
      id: index === 0 ? `${id}-first` : undefined
    }))}
    bind:selected
    data-testid={testId} />
{:else if field.type === 'referenceList'}
  <Picker {...shared} type="multiple" {name} {options} {required} bind:value={selected} inputTestId={testId} />
{:else if field.type === 'reference'}
  <Picker {...shared} {name} {options} {required} value={text} inputTestId={testId} />
{:else if field.type === 'date'}
  <DateField {...shared} {name} {required} value={text} data-testid={testId} />
{:else if field.type === 'boolean'}
  <FormField {...shared} type="checkbox" {name} checked={initial === true} data-testid={testId} />
{:else if field.type === 'color'}
  <ColorField
    {id}
    {name}
    label={shared.label}
    hint={shared.hint}
    value={initial as { normal?: string; dark?: string } | null | undefined}
    error={errorInDark ? undefined : error}
    darkError={errorInDark ? error : undefined}
    data-testid={testId} />
{:else if field.type === 'choice'}
  <FormField {...shared} type="select" {name} {required} value={text} data-testid={testId}>
    {#if !required || !initial}
      <option value="">{t('adminApp.collections.editor.notSet')}</option>
    {/if}
    {#each choiceValuesOf(field) as value (value)}
      <option {value}>{t(words.options![value])}</option>
    {/each}
  </FormField>
{:else}
  <FormField
    {...shared}
    type={field.type === 'number' ? 'number' : words.multiline ? 'textarea' : 'text'}
    {name}
    {required}
    step={field.type === 'number' ? 'any' : undefined}
    maxlength={words.maxLength}
    value={text}
    data-testid={testId} />
{/if}
