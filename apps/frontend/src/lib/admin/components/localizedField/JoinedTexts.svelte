<!--@component

# Joined texts

The inputs of one text in several languages, joined as in the shared `Input`: side by side where the closest `@container` has room for them all, and one below the other where not. Each has its language's name inside, unless `hasHeaderRow` and side by side.

### Properties

- `id`, `label`, `name`, `locales`, `values`: what the inputs are of and named after.
- `shown`: how many of the languages are shown; the inputs of the others are hidden, and posted. Default: all
- `multiline`, `hasHeaderRow`, `required`, `readonly`, `invalid`, `maxlength`, `placeholder`, `describedBy`, `testIdPrefix`: see `JoinedTexts.type.ts`.
- `onInput`, `onKeydown`, `onPaste`, `onclick`: called for any of the inputs.

### Usage

```tsx
<div class="@container">
  <JoinedTexts {id} {label} {name} {locales} {values} onInput={(code, text) => (values = { ...values, [code]: text })} />
</div>
```
-->

<script lang="ts">
  import { fieldClass, insideLabelClass, tallFieldClass, textareaClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { BESIDE_CELL_CLASS, besideClass, besideCornerClass } from './beside';
  import type { JoinedTextsProps } from './JoinedTexts.type';

  let {
    id,
    label,
    name,
    locales,
    values,
    shown = locales.length,
    multiline = false,
    hasHeaderRow = false,
    required = false,
    readonly,
    invalid = false,
    maxlength,
    placeholder,
    describedBy,
    testIdPrefix,
    onInput,
    onKeydown,
    onPaste,
    onclick
  }: JoinedTextsProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const labelled = $derived(shown > 1);

  /** The height and padding of a single-line field with its language inside, which a header row makes needless. */
  const HEADED_CLASS =
    'h-[calc(2.75rem+(1_-_var(--beside))*0.5rem)] pt-[calc((1_-_var(--beside))*1.25rem)] pb-[calc((1_-_var(--beside))*0.125rem)]';

  function textOf(code: string): string {
    return Object.hasOwn(values, code) ? (values[code] ?? '') : '';
  }
</script>

<div class={cn('flex flex-wrap', besideClass(shown, hasHeaderRow))}>
  {#each locales as locale, index (locale.code)}
    {@const shared = {
      id: `${id}-${locale.code}`,
      name: `${name}.${locale.code}`,
      lang: locale.code,
      'aria-label':
        locales.length > 1
          ? t('adminApp.components.localizedField.inputLabel', { field: label, language: locale.name })
          : label,
      'aria-describedby': describedBy,
      'aria-invalid': invalid ? ('true' as const) : undefined,
      'aria-required': required && index === 0 ? ('true' as const) : undefined,
      required: required && index === 0,
      readonly,
      maxlength,
      placeholder,
      onclick,
      'data-testid': testIdPrefix && `${testIdPrefix}-${locale.code}`
    }}
    {@const corners = besideCornerClass(index, shown)}
    <div class={BESIDE_CELL_CLASS} hidden={index >= shown}>
      {#if labelled}
        <span class={cn(insideLabelClass, hasHeaderRow && 'opacity-[calc(1_-_var(--beside))]')} aria-hidden="true"
          >{locale.name}</span>
      {/if}
      {#if multiline}
        <textarea
          {...shared}
          rows="3"
          class={cn(textareaClass, corners, labelled && 'pt-24', '[field-sizing:content] h-full')}
          value={textOf(locale.code)}
          oninput={({ currentTarget }) => onInput?.(locale.code, currentTarget.value)}></textarea>
      {:else}
        <input
          {...shared}
          type="text"
          class={cn(
            fieldClass,
            corners,
            onclick && 'cursor-pointer',
            'placeholder:text-warning',
            labelled && (hasHeaderRow ? HEADED_CLASS : tallFieldClass)
          )}
          value={textOf(locale.code)}
          oninput={({ currentTarget }) => onInput?.(locale.code, currentTarget.value)}
          onkeydown={(event) => onKeydown?.(event, index)}
          onpaste={(event) => onPaste?.(event, index)} />
      {/if}
    </div>
  {/each}
</div>
