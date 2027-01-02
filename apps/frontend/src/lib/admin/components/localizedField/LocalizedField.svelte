<!--@component

# Localized field

One translatable field of an Admin form: a `<fieldset>` whose legend names the field, with an input per locale, joined as in the shared `Input`. In a wide place the languages stand side by side.

- Each input is named `{name}.{locale code}`, has `lang` set to its locale, and is labelled with the field's name and its language.
- Only the first locale's input, the default locale's, is `required`. While it is empty the legend has the warning colour.
- Without `translationsExpected`, only the default locale's input is shown at first, with a button that counts the translations and shows them. The hidden inputs are posted too, and one that an error summary leads to is shown.
- A hint and an error are shown below the inputs and tied to the fieldset by `aria-describedby`, before any ids the caller passes in its own `aria-describedby`.

### Properties

- `label`: the field's name.
- `name`: the form name the inputs are named after.
- `locales`: `{ code, name }` per input, the default locale first.
- `values`: the initial text of each input, by locale code.
- `onChange`: called with the text of every locale on each input. A caller that uses it passes the new texts back as `values`.
- `multiline`: render textareas. Default: `false`
- `required`: whether the first locale's input must be filled. Default: `false`
- `translationsExpected`: whether every translation is expected, which shows them all at first. Default: `required`
- `maxlength`: the maximum length of each input's text.
- `testIdPrefix`: each input's `data-testid` is `{testIdPrefix}-{locale code}`, and the button's `{testIdPrefix}-translations`.
- `hint`, `error`: a hint and an error below the inputs.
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
  import { untrack } from 'svelte';
  import { onReveal } from '#lib/admin/components/errorSummary/index.ts';
  import { FieldMessages, RequiredMark } from '#lib/admin/components/formField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { isBlankText } from '#lib/utils/localizedText.ts';
  import JoinedTexts from './JoinedTexts.svelte';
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
    translationsExpected = required,
    maxlength,
    testIdPrefix,
    hint,
    error,
    id = uid,
    'aria-describedby': describedByProp = undefined,
    ...restProps
  }: LocalizedFieldProps = $props();

  const describedBy = $derived(
    idRefs(hint ? `${id}-hint` : undefined, error ? `${id}-error` : undefined, describedByProp)
  );

  /** The texts as typed. */
  let texts = $derived(values as Record<string, string>);
  const filled = $derived(locales.filter(({ code }) => !isBlankText(texts[code])).length);
  const isMissing = $derived(required && isBlankText(texts[locales[0]?.code]));

  let open = $state(untrack(() => translationsExpected));

  function handleInput(code: string, text: string): void {
    texts = { ...texts, [code]: text };
    onChange?.(texts);
  }
</script>

<fieldset
  {...concatClass(restProps, '@container min-w-0')}
  aria-describedby={describedBy}
  {@attach onReveal(() => (open = true))}>
  <legend id="{id}-legend" class={cn(labelClass, isMissing && 'text-warning')}>
    {label}
    {#if isMissing}<RequiredMark />{/if}
  </legend>
  <JoinedTexts
    {id}
    {label}
    {name}
    {locales}
    values={texts}
    shown={open ? locales.length : 1}
    {multiline}
    {required}
    invalid={!!error}
    {maxlength}
    {testIdPrefix}
    onInput={handleInput} />
  <div class="gap-x-md flex flex-wrap items-start justify-between">
    <div class="min-w-0 flex-[1_1_12rem]"><FieldMessages {id} {hint} {error} /></div>
    {#if !translationsExpected && locales.length > 1}
      <Button
        type="button"
        icon={open ? 'hide' : 'language'}
        text={open
          ? t('components.input.hideTranslations')
          : t('adminApp.components.localizedField.translations', { filled, total: locales.length })}
        aria-expanded={open}
        aria-describedby="{id}-legend"
        data-testid={testIdPrefix && `${testIdPrefix}-translations`}
        onclick={() => (open = !open)} />
    {/if}
  </div>
</fieldset>
