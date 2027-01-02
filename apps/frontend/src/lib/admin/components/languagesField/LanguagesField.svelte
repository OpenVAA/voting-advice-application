<!--@component

# Languages field

The languages of a project: each chosen one on a line of its own, added from a combobox that is typed in to search, and, when there are several, a Default radio on each line.

- A language that is removed while it is the default hands the default to the first one left, and a single language is the default.

### Properties

- `label`: the field's label.
- `info`: a sentence that helps to choose.
- `pool`: every language that can be chosen, with its name.
- `locales`: bindable, the codes of the chosen languages, in the pool's order.
- `defaultLocale`: bindable, the code of the default language.
- `error`: the field's error.
- `id`: the id of the combobox.
- `testId`: the test id of the combobox; a language's Default radio has it with `-default-{code}`.

### Accessibility

- The Default radios share one name, so they are one tab stop and the arrow keys move between them. Each shows "Default" and is named with its language, as "Finnish is the default language".

### Usage

```tsx
<LanguagesField label="Languages" {pool} bind:locales bind:defaultLocale />
```
-->

<script lang="ts">
  import { Input, Radio } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { AnyChoice } from '@openvaa/data';
  import type { LanguagesFieldProps } from './LanguagesField.type';

  let {
    label,
    info,
    pool,
    locales = $bindable(),
    defaultLocale = $bindable(),
    error,
    id,
    testId
  }: LanguagesFieldProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const uid = $props.id();
  const options = $derived(pool.map(({ code, name }) => ({ id: code, label: name })));

  function setLocales(value: unknown): void {
    const chosen = value as Array<string>;
    locales = pool.map(({ code }) => code).filter((code) => chosen.includes(code));
    if (!locales.includes(defaultLocale)) defaultLocale = locales[0] ?? '';
  }
</script>

{#snippet optionAction(option: AnyChoice)}
  {#if locales.length > 1}
    <Radio
      name="{uid}-default"
      value={String(option.id)}
      group={defaultLocale}
      onchange={() => (defaultLocale = String(option.id))}
      label={t('adminApp.components.languagesField.default')}
      aria-label={t('adminApp.components.languagesField.defaultOf', { language: option.label })}
      containerProps={{ class: 'shrink-0' }}
      data-testid={testId && `${testId}-default-${option.id}`} />
  {/if}
{/snippet}

<Input
  type="select-multiple"
  {id}
  {label}
  {info}
  {options}
  value={$state.snapshot(locales)}
  onChange={setLocales}
  bind:error={() => error, () => undefined}
  {optionAction}
  data-testid={testId} />
