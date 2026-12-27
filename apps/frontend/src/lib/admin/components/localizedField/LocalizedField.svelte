<!--@component

# Localized field

One translatable field of an Admin form: a `<fieldset>` whose legend names the field, with a labelled input per locale, each a `FormField`.

- Each input is named `{name}.{locale code}`, has `lang` set to its locale, and is labelled with the field's name and its language.
- Only the first locale's input, the default locale's, is `required`.
- A hint and an error are shown below the legend and tied to the fieldset by `aria-describedby`, before any ids the caller passes in its own `aria-describedby`.

### Properties

- `label`: the field's name.
- `name`: the form name the inputs are named after.
- `locales`: `{ code, name }` per input, the default locale first.
- `values`: the initial text of each input, by locale code.
- `onChange`: called with the text of every locale on each input. A caller that uses it passes the new texts back as `values`.
- `multiline`: render textareas. Default: `false`
- `required`: whether the first locale's input must be filled. Default: `false`
- `maxlength`: the maximum length of each input's text.
- `testIdPrefix`: each input's `data-testid` is `{testIdPrefix}-{locale code}`.
- `hint`, `error`: a hint and an error below the legend.
- `aria-describedby`: more ids describing the field, such as a note the caller shows after it; added after the hint's and the error's.
- `id`: the base of the ids; each input's is `{id}-{locale code}`. Default: `$props.id()`
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<LocalizedField
  label={t('common.shortName')}
  name="short_name"
  {locales}
  values={entity.shortName ?? {}}
  maxlength={200}
  testIdPrefix="admin-contestant-field-short_name" />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass, idRefs } from '#lib/utils/components.ts';
  import type { LocalizedFieldProps } from './LocalizedField.type';

  const { t } = getAppContext();
  const uid = $props.id();

  let {
    label,
    name,
    locales,
    values = {},
    onChange,
    multiline = false,
    required = false,
    maxlength,
    testIdPrefix,
    hint,
    error,
    id = uid,
    'aria-describedby': describedByProp = undefined,
    ...restProps
  }: LocalizedFieldProps = $props();

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);

  const describedBy = $derived(idRefs(hint ? hintId : undefined, error ? errorId : undefined, describedByProp));

  function textIn(code: string): string {
    return Object.hasOwn(values, code) ? (values[code] ?? '') : '';
  }
</script>

<fieldset {...concatClass(restProps, 'flex flex-col gap-sm')} aria-describedby={describedBy}>
  <legend class="font-bold">{label}</legend>
  {#if hint}
    <p id={hintId} class="small-info">{hint}</p>
  {/if}
  {#if error}
    <p id={errorId} class="text-error text-sm">{error}</p>
  {/if}
  {#each locales as locale, index (locale.code)}
    <FormField
      type={multiline ? 'textarea' : 'text'}
      id="{id}-{locale.code}"
      label={t('adminApp.components.localizedField.inputLabel', { field: label, language: locale.name })}
      labelClass="font-normal"
      name="{name}.{locale.code}"
      lang={locale.code}
      value={textIn(locale.code)}
      oninput={({ currentTarget }) =>
        onChange?.({ ...(values as Record<string, string>), [locale.code]: currentTarget.value })}
      {maxlength}
      required={required && index === 0}
      data-testid={testIdPrefix ? `${testIdPrefix}-${locale.code}` : undefined} />
  {/each}
</fieldset>
