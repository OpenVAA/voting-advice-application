<!--
@component The per-locale field stack `Input` renders for its multilingual text kinds. One field per offered locale, in the order displayed locale, required locale, the rest: the displayed locale and the `requiredLocale` are always shown, the others appear when translations are revealed. A language label is visible whenever more than one field is, also on the field that has focus.

Each field and its language label carry `lang` set to their locale. Every field names `describedBy` in its `aria-describedby`, the displayed locale's field also `translationInfoId` when it is given, and every field is marked `aria-invalid` while `invalid`; the `requiredLocale`'s field is marked `aria-required`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `MultilingualTextPart.type.ts`.

### Callbacks
- `onChange`: triggered when a locale's field changes, with the originating event and that locale.
- `onInput`: triggered on every edit of a locale's field, with the originating event and that locale.

### Bindable functions
- `focus`: Moves focus to the first field, which is the displayed locale's.
-->

<script lang="ts">
  import { isLocalizedString } from '@openvaa/app-shared';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { cornerClass, fieldClass, insideLabelClass, overlapClass, tallInputClass, textareaClass } from '../shared';
  import { bed } from '../../bed.svelte';
  import type { MultilingualTextPartProps } from './MultilingualTextPart.type';

  let {
    id,
    type,
    value,
    placeholder,
    disabled,
    isTranslationsVisible,
    requiredLocale,
    describedBy,
    translationInfoId,
    invalid,
    restProps,
    pendingText,
    onChange,
    onInput
  }: MultilingualTextPartProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // `locale` here is the i18n plain-string locale from ComponentContext (NOT the flattened AppContext rune handle); read off `ctx` to keep the audit grep clean.
  const ctx = getComponentContext();
  const { locales, t } = ctx;
  const currentLocale = ctx.locale;

  ////////////////////////////////////////////////////////////////////
  // Which fields are rendered
  ////////////////////////////////////////////////////////////////////

  /** The offered locales in field order: the displayed one, the required one, the rest. */
  const orderedLocales = $derived([
    ...new Set([currentLocale, ...(requiredLocale ? [requiredLocale] : []), ...locales])
  ]);
  /** The locales whose field is rendered. A prefix of `orderedLocales`, so revealing the translations moves no field. */
  const visibleLocales = $derived(
    isTranslationsVisible
      ? orderedLocales
      : orderedLocales.filter((locale) => locale === currentLocale || locale === requiredLocale)
  );
  /** Whether the language labels are visible: whenever more than one field is on screen. */
  const showLanguageLabels = $derived(visibleLocales.length > 1);

  ////////////////////////////////////////////////////////////////////
  // Value handling
  ////////////////////////////////////////////////////////////////////

  /**
   * Gets the subvalue of `value` for `locale`. Used to ensure typing.
   */
  function getLocalizedValue(locale: string): string {
    const pending = pendingText?.[locale];
    if (pending != null) return pending;
    return isLocalizedString(value) ? ((value as LocalizedString)[locale] ?? '') : '';
  }

  ////////////////////////////////////////////////////////////////////
  // Keyboard navigation
  ////////////////////////////////////////////////////////////////////

  /** The description of the field at `index`: the displayed locale's, first in order, also names the translation info. */
  function describedByAt(index: number): string | undefined {
    return idRefs(describedBy, index === 0 ? translationInfoId : undefined);
  }

  /** The rendered fields, in field order. `$state`, because `bind:this` writes its members. */
  const fields: Array<HTMLElement> = $state([]);

  /**
   * Move focus to the first field, which is the displayed locale's. Does nothing when no field is rendered.
   */
  export function focus(): void {
    fields[0]?.focus();
  }
</script>

<div class="flex flex-col">
  {#each visibleLocales as locale, i (locale)}
    {@const isTextarea = type === 'textarea-multilingual'}
    {@const shared = {
      id: `${id}-${locale}`,
      lang: locale,
      'aria-labelledby': `${id}-label ${id}-label-${locale}`,
      'aria-describedby': describedByAt(i),
      'aria-invalid': invalid ? ('true' as const) : undefined,
      'aria-required': locale === requiredLocale ? ('true' as const) : undefined,
      placeholder,
      disabled
    }}
    <div class={overlapClass(i)}>
      <!-- The language label inside the field, above the text. While it is not shown it takes no space but still names the field. -->
      <!-- svelte-ignore a11y_label_has_associated_control -->
      <label id="{id}-label-{locale}" lang={locale} class={showLanguageLabels ? insideLabelClass[bed.knobs.height as 'slight'] : 'sr-only'}
        >{t(assertTranslationKey(`lang.${locale}`))}</label>
      {#if isTextarea}
        <textarea
          {...shared}
          rows="4"
          {...concatClass(restProps ?? {}, cn(textareaClass, 'block', cornerClass(i, visibleLocales.length), showLanguageLabels && 'pt-24'))}
          bind:this={fields[i]}
          onchange={(e) => onChange?.(e, locale)}
          oninput={(e) => onInput?.(e, locale)}
          value={getLocalizedValue(locale)}></textarea>
      {:else}
        <input
          type="text"
          {...shared}
          {...concatClass(restProps ?? {}, cn(fieldClass, cornerClass(i, visibleLocales.length), showLanguageLabels && tallInputClass[bed.knobs.height as 'slight']))}
          bind:this={fields[i]}
          onchange={(e) => onChange?.(e, locale)}
          oninput={(e) => onInput?.(e, locale)}
          value={getLocalizedValue(locale)} />
      {/if}
    </div>
  {/each}
</div>
