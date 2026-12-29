<!--
@component Display any data input, its associated label and possible info. The HTML element used to for the input is defined by the `type` property.

The input itself is wrapped in multiple container elements, the outermost of which can be passed the `containerProps` prop.

Multilingual features are only available if the `locales` store contains more than one locale.

### Properties

- `type`: The type of input element to use. This also defines the type of the `value` prop, which of the other properties are allowed or required, and the HTML element rendered.
  - `boolean`: A boolean toggle.
  - `color`: A colour as a hex code: a text field for the code, and the platform colour picker over a round swatch. The value is lowercase `#rrggbb` or nothing; an entry that is not a hex colour stays in the field, shows an error and leaves the value as it was.
  - `date`: A date input.
  - `image`: An image file input.
  - `multiple-text`: A row list of plain text inputs, one per value.
  - `multiple-text-multilingual`: A row list whose every row is a multilingual text input.
  - `number`: A numeric input.
  - `password`: A masked single-line text input with a button that shows and hides what was typed. The value is written on every input event, and is masked as the server renders it. The control asks the platform not to capitalise, correct or spell-check what is typed, masked and revealed alike. The button keeps one name and says whether it is pressed with `aria-pressed`, pressed while what was typed is shown. A pointer press on the button does not take focus from the control and leaves focus on the control with the caret at the end and nothing selected; a press from the keyboard leaves focus on the button, so that the next press toggles again.
  - `ranking`: `RankingInput`, which ranks the options in order of preference. `minItems` and `maxItems` are the fewest and the most choices to rank. The label is above the input and names its group.
  - `select`: A combobox (`Select` with autocomplete) offering the options. While nothing is chosen, it shows a prompt (the `placeholder`). A choice cannot be cleared.
  - `select-multiple`: A combobox offering the options not yet selected, from which multiple options can be selected, and the list of the selected ones. See also the `ordered` prop.
  - `text`: A single-line text input.
  - `text-multilingual`: A multilingual single-line text input.
  - `textarea`: A multi-line text input.
  - `textarea-multilingual`: A multilingual multi-line text input.
- `label`:  The label to show for the input or group of inputs if `multilingual`.
- `containerProps`: Any additional props to be passed to the container element of the input.
- `id`: The id of the input. If not provided, a unique id will be generated.
- `info`: Additional info displayed below the input.
- `disabled`: Works the same way as a normal `input`'s `disabled` attribute.
- `locked`: If `locked` the input will be disabled and a lock icon is displayed.
- `autocomplete`: The `autocomplete` token of the control, for an input that collects a value the browser can fill in, such as the user's own name. @default undefined
- `name`: The name the control is submitted under in a form. @default undefined
- `autocorrect`: Whether the browser may correct what is typed into the control, as Safari does. @default undefined
- `passwordrules`: A rule string for browsers that suggest passwords, for the `password` kind. @default undefined
- `required`: If `true`, a badge will be displayed next to the input when its value is empty, and the control of a kind that renders one control is marked `aria-required`. @default false
- `requiredLocale`: The locale whose entry must not be blank, for the `text-multilingual` and `textarea-multilingual` kinds. On a `required` input, `required` is then judged on that entry instead of on the whole value, that locale's field is shown even while the translations are hidden, and the required language is named in the info line. A locale that is not a supported one is ignored. @default undefined
- `value`: Bindable: the value of the input. Depends on the `type` prop.
- `error`: Bindable: the message shown as the inline error. A caller sets it to put the input in error, and the input sets it itself when it refuses an entry. Cleared when the user edits the input.
- `validate`: Whether the `url` and `email` kinds judge an entry when it is committed: refuse one that is not a URL or an address with their own error, and store a usable one without its spaces. With `false` the caller judges the entry and every entry is stored as typed. @default true
- `commitOn`: When the text kinds take an entry in: `'change'` when it is committed, or `'input'` while typing. A single-line kind (`text`, `url`, `email`) then takes it on every keystroke, as typed and without the judgement `validate` asks for, which then waits for the commit. A textarea kind reports the text once typing has paused for `TEXTAREA_COMMIT_DELAY_MS`, at once when the field is committed, and before the input is destroyed, always to the `onChange` given when the text was typed: a handler that depends on route state binds its target in the function it passes. @default 'change'
- `errorTestId`: The test id of the inline error. @default 'input-error'
- `errorReason`: A word naming why the input is in error, written on the inline error as `data-reason`. Nothing is written without one.
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default false
- `options`: The options to show for a `select` or `select-multiple` input, or the choices to rank for a `ranking` input.
- `ordered`: If `true`, the selected values of a `select-multiple` input keep their order, and each can be moved up or down. @default false
- `minItems`: The minimum number of rows for a `multiple-text` input, or the fewest choices to rank for a `ranking` input. @default 1
- `maxItems`: The maximum number of rows for a `multiple-text` input, the most options to select in a `select-multiple` input, or the most choices to rank for a `ranking` input. In a `select-multiple` input an option over the limit is not added, which is no error; the info line states a limit below the number of options.
- `min`, `max`: The least and the greatest value a `number` input takes. The info line states them, and an entry outside them is refused with an error.
- `warnUnmetConstraint`: Whether the sentence of a `ranking` input stating how many choices to rank is drawn in the warning colour while the number ranked is outside the bounds. @default false
- `rangeLabels`: The labels of the two ends of a `ranking` input, shown above and below the ranking when given and not blank.
- `maxFilesize`: The maximum file size for `image` inputs. @default `20 * 1024**2` (20MB)
- `multilingualInfo`: Additional info displayed below the input for multilingual input together with possible `info`. @default t('components.input.multilingualInfo')
- `accept`: The file types the `image` kind's file dialog offers. @default `'image/jpeg, image/png, image/gif'`
- `imageFit`: How the `image` kind's preview fits its square, `cover` or `contain`. @default `'cover'`
- `imageInfo`: The sentence on the `image` kind's size limit in its info line. @default `t('components.input.imageInfo', { maxFilesize })`
- `form`: The id of the form the `image` kind's file input belongs to; with `name`, the chosen file is posted as that form's field.
- Any valid attributes of the HTML element (`input` or `textarea`) used for the input, except in the case of `image`, whose hidden input takes `name` alone. For the `select` and `select-multiple` kinds, they reach the combobox's text input.

### Snippets

- `imageAction`: A control for the `image` kind's row, rendered before the button that opens the file dialog, as that button's sibling.

### Functions

- `focus()`: Move focus to the control, or for a kind with several controls to its main one.
- `checkValidity()`: Whether the control of a kind that renders one control reports its entry valid, as the element's own `checkValidity()` does. `false` for a kind that renders no single control.

### Accessibility

- The info line has the id `{id}-info` and the inline error the id `{id}-error`. Every control of the input names the ones that are rendered in its `aria-describedby`, after any `aria-describedby` the caller passed.
- An entry the browser cannot read in the `number` or `date` kind is refused with its own error and reported as no change, as an invalid URL is.
- The inline error is put into an assertive live region that is always rendered, so that it is announced, and the control is `aria-invalid` while it is shown. An error that appears as focus leaves the control, such as one judged when the entry is committed with Tab, is shown at once and, if focus is elsewhere `ANNOUNCEMENT_DELAY_MS` later, repeated with the field's label in a polite region, which a screen reader reads after the control it has moved to.
- The `select` kind is the combobox of `Select`, named by the input's label: its list opens on focus, a click or an arrow key, the highlighted option is its `aria-activedescendant`, Enter chooses that option and Escape closes the list. Its row lets the list extend beyond it.
- Each locale's field of a multilingual kind, and its language label, carries `lang`. The language label inside a `textarea-multilingual` field is stacked above the field, so that it stays visible while the field has focus.
- The translation info of a multilingual kind, shown in the info line, has the id `{id}-translation-info`. Only the displayed locale's field names it in its `aria-describedby`, the first row's for a multi-text kind, and only while the translations are hidden.
- While the translations are shown, the translations toggle, whose visible text is then a bare "Hide", is named "Hide translations" (`components.input.hideTranslationsLabel`), which holds the visible text in every locale.
- The field of the `number` kind is not written while the user steps or types its value, so that a screen reader reads each new value.
- For `select-multiple` and the multi-text kinds, see the Accessibility sections of `SelectMultiplePart` and `MultipleTextPart` in `./parts`.
- For `ranking`, see the Accessibility section of `RankingInput` in `#lib/components/ranking`. Its group is not marked `aria-required` or `aria-invalid`, which a group does not take: the `required` badge and the error, which describes every pool row, carry them.

### Callbacks

- `onChange`: Event handler triggered when the value changes with the new `value`.

### Usage

```tsx
<Input type="text" label="Name" placeholder="Enter your name" onChange={(v) => console.info(v)} />

<Input type="select-multiple" label="Favourite colours" ordered value={['c3', 'c1']} options={[
    { id: 'c1', label: 'Red' },
    { id: 'c2', label: 'Blue' },
    { id: 'c3', label: 'Green' },
  ]}
  onChange={(v) => console.info(v)}
  info="Select any number of colours in the order you prefer them." />
```
-->

<script lang="ts">
  import { isLocalizedString, log } from '@openvaa/app-shared';
  import { isEmptyValue } from '@openvaa/core';
  import { getEffectiveSelectionBounds, isSelectionCountWithinBounds } from '@openvaa/data';
  import { flushSync, getContext, onMount } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage, LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { RankingInput } from '#lib/components/ranking/index.ts';
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { toHexColor } from '#lib/utils/color/toHexColor.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { isEmailLike } from '#lib/utils/email.ts';
  import { checkUrl } from '#lib/utils/links.ts';
  import { missingRequiredLocale } from '#lib/utils/localizedText.ts';
  import { MultiSelection } from '#lib/utils/multiSelection.svelte.ts';
  import { bed } from '../bed.svelte';
  import { ANNOUNCEMENT_DELAY_MS } from './liveAnnouncer.svelte';
  import ImagePart from './parts/ImagePart.svelte';
  import MultilingualTextPart from './parts/MultilingualTextPart.svelte';
  import MultipleTextPart from './parts/MultipleTextPart.svelte';
  import SelectMultiplePart from './parts/SelectMultiplePart.svelte';
  import {
    cornerClass,
    endPadding,
    fieldClass,
    fieldEndClass,
    iconBadgeClass,
    infoClass,
    insideLabelClass,
    labelLookClass,
    overlapClass,
    selectClass,
    tallInputClass,
    textareaClass,
    tightButtonClass
  } from './shared';
  import { createTextareaCommit, TEXTAREA_COMMIT_DELAY_MS } from './textareaCommit.svelte';
  import type { RankingRangeLabels } from '@openvaa/app-shared';
  import type { Id } from '@openvaa/core';
  import type { AnyChoice } from '@openvaa/data';
  import type { HTMLAttributes } from 'svelte/elements';
  import type { TranslationsPayload } from '#lib/i18n/types.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { InputProps } from './Input.type';

  // `validate` belongs to the `url` and `email` arms only, and `warnUnmetConstraint` and `rangeLabels` to the `ranking` arm; widened here so that they can be destructured from every arm.
  let {
    type,
    label,
    containerProps,
    id,
    info,
    locked,
    required,
    requiredLocale,
    value = $bindable(),
    error = $bindable(),
    validate = true,
    warnUnmetConstraint = false,
    rangeLabels,
    commitOn = 'change',
    errorTestId = 'input-error',
    errorReason,
    onShadedBg,
    onChange,
    placeholder,
    options,
    ordered,
    disabled,
    maxFilesize = 20 * 1024 * 1024,
    imageAction,
    accept,
    imageFit,
    form,
    imageInfo,
    joined,
    multilingualInfo,
    minItems,
    maxItems,
    min,
    max,
    'aria-describedby': callerDescribedBy,
    ...restProps
  }: InputProps & {
    validate?: boolean;
    warnUnmetConstraint?: boolean;
    rangeLabels?: RankingRangeLabels;
    joined?: 'above' | 'below';
  } = $props();

  ////////////////////////////////////////////////////////////////////
  // Test bed: which fields hide their label. In the app the caller passes `hideLabel`.
  ////////////////////////////////////////////////////////////////////

  const place = getContext<string | undefined>('place');
  const isLabelHidden = $derived(
    (type === 'text' && restProps.name === 'code' && bed.knobs.hidden === 'all') ||
      (type === 'email' && place === 'signin' && bed.knobs.hidden !== 'none') ||
      (type === 'password' && (place === 'signin' ? bed.knobs.hidden !== 'none' : bed.knobs.hidden === 'all'))
  );
  const joinIndex = $derived(!isLabelHidden || !joined ? undefined : joined === 'above' ? 1 : 0);
  const shrinks = $derived(isLabelHidden && bed.knobs.typed === 'shrink');
  const effectivePlaceholder = $derived(isLabelHidden ? label : placeholder);

  const uid = $props.id();
  const effectiveId = $derived(id ?? uid);

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // `locale` here is the plain-string locale of ComponentContext, not the AppContext rune handle.
  const ctx = getComponentContext();
  const { locales, t } = ctx;
  const currentLocale = ctx.locale;

  ////////////////////////////////////////////////////////////////////
  // Handling multilinguality, disabled and other cases
  ////////////////////////////////////////////////////////////////////

  /** The size limit in megabytes as the messages show it, rounded down and written as the displayed locale writes numbers. */
  const maxFilesizeInMB = $derived(
    new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: 2 }).format(
      Math.floor(((maxFilesize ?? 0) / (1024 * 1024)) * 100) / 100
    )
  );
  const multilingual = $derived(type.endsWith('-multilingual'));
  /** Whether the multi-text row list is rendered instead of a single field. */
  const isMultipleText = $derived(type.startsWith('multiple-text'));
  /** The locale the `required` rule is judged on, when the per-locale rule is in effect: a `required` input of a multilingual text kind whose `requiredLocale` is an offered locale. */
  const effectiveRequiredLocale = $derived(
    required && multilingual && !isMultipleText && requiredLocale && locales.includes(requiredLocale)
      ? requiredLocale
      : undefined
  );

  /*** Extend info — derived so the prop isn't mutated. */
  const effectiveMultilingualInfo = $derived(
    multilingual && locales.length > 1 && multilingualInfo != ''
      ? (multilingualInfo ?? t('components.input.multilingualInfo'))
      : ''
  );
  const requiredLocaleInfo = $derived(
    effectiveRequiredLocale && locales.length > 1
      ? t('components.input.requiredLocaleInfo', {
          language: t(assertTranslationKey(`lang.${effectiveRequiredLocale}`))
        })
      : ''
  );
  /** The sentence of the info line stating the limit an entry is held to: the range of a `number`, or the most options of a `select-multiple` that offers more. */
  const entryLimitInfo = $derived.by(() => {
    if (isDisabled) return '';
    if (type === 'number') {
      if (min != null && max != null)
        return t('components.input.numberRange', { min: formatNumber(min), max: formatNumber(max) });
      if (min != null) return t('components.input.numberMin', { min: formatNumber(min) });
      if (max != null) return t('components.input.numberMax', { max: formatNumber(max) });
    }
    if (type === 'select-multiple' && maxItems != null && maxItems < (options?.length ?? 0))
      return t('components.input.selectAtMost', { max: formatNumber(maxItems) });
    return '';
  });
  /** The info line every control is described by. The translation info is held apart, in `effectiveMultilingualInfo`. */
  const effectiveInfo = $derived.by(() => {
    let result = info ?? '';
    if (requiredLocaleInfo) result += ` ${requiredLocaleInfo}`;
    if (entryLimitInfo) result += ` ${entryLimitInfo}`;
    if (type === 'image') {
      result += ` ${imageInfo ?? t('components.input.imageInfo', { maxFilesize: maxFilesizeInMB })}`;
    }
    return result.trim() || undefined;
  });

  let isDisabled = $derived(!!(disabled || locked));
  /** For image input */
  let isLoading = $state(false);
  let isTranslationsVisible = $state(false);
  let showRequired = $derived.by(() => {
    if (!required) return false;
    if (effectiveRequiredLocale)
      return missingRequiredLocale(value as LocalizedString | null | undefined, effectiveRequiredLocale);
    // A ranking answers the question only once it ranks as many choices as its bounds ask
    if (type === 'ranking') {
      const count = Array.isArray(value) ? value.length : 0;
      return !isSelectionCountWithinBounds(
        count,
        getEffectiveSelectionBounds(options?.length ?? 0, minItems, maxItems)
      );
    }
    return isEmptyValue(value);
  });

  /** The marks stand after the label, or inside the field at its end when the label is hidden. */
  const markCount = $derived(isLabelHidden ? (showRequired ? 1 : 0) + (locked ? 1 : 0) : 0);

  /** The ids of what is rendered under the field, after any description the caller passed. */
  const describedBy = $derived(
    idRefs(
      callerDescribedBy,
      effectiveInfo ? `${effectiveId}-info` : undefined,
      error ? `${effectiveId}-error` : undefined
    )
  );
  /** The sentence about translations, shown only while they are hidden. The field's own info stays. */
  const shownMultilingualInfo = $derived(isTranslationsVisible ? '' : effectiveMultilingualInfo);
  /** The id of the translation info, given to the displayed locale's field alone and only while the translations are hidden, so that it is not read again with every field. */
  const translationInfoId = $derived(
    shownMultilingualInfo ? `${effectiveId}-translation-info` : undefined
  );
  /** What the control of a kind that renders exactly one carries: its description, its error state and whether it is required. */
  const controlAria = $derived({
    'aria-describedby': describedBy,
    'aria-invalid': error ? ('true' as const) : undefined,
    'aria-required': required ? ('true' as const) : undefined
  });

  function handleToggleTranslations(): void {
    isTranslationsVisible = !isTranslationsVisible;
    if (isTranslationsVisible) refocus();
  }

  ////////////////////////////////////////////////////////////////////
  // Value initialization and handling in special cases
  ////////////////////////////////////////////////////////////////////

  // Make a clone of the initial value to prevent modification of the original value
  if (typeof value === 'object' && value !== null) value = structuredClone(value);
  // Make sure the initial value is valid
  ensureValue();

  /** The chosen and the remaining options of `select-multiple`. */
  const selection = new MultiSelection<AnyChoice>({
    items: () => (type === 'select-multiple' && options) || [],
    // A spread parent that passes no `value` resets it to `undefined` on any later prop change.
    value: () => (Array.isArray(value) ? (value as Array<Id>) : []),
    onChange: (ids) => {
      value = ids;
      onChange?.(value);
    },
    rules: () => ({ ordered, max: maxItems ?? undefined })
  });
  /** The sentence shown and announced while `select-multiple` holds its most options and others are left. */
  const limitText = $derived(
    maxItems != null && !isDisabled && selection.full && !selection.complete
      ? t('components.input.selectionLimitReached', { max: formatNumber(maxItems) })
      : undefined
  );

  /**
   * Ensure that the value is valid for the given type.
   */
  function ensureValue(): void {
    // Empty string values
    if (type === 'text' || type === 'textarea' || type === 'url' || type === 'email' || type === 'password') {
      value ??= '';
    }
    // Multi-text values are collections; the row list pads them to its own floor.
    if (isMultipleText) {
      if (!Array.isArray(value)) value = [];
      return;
    }
    // Initialize the value for an empty `LocalizedString`
    if (multilingual && !isLocalizedString(value)) {
      value = typeof value === 'string' ? { [currentLocale]: value } : {};
    }
    // A ranking holds only ids of the options, each once
    if (type === 'ranking') {
      // Narrowed by hand, as for `select-multiple` below.
      value = Array.isArray(value)
        ? [...new Set(value as Array<Id>)].filter((v) => options?.some((o) => o.id === v))
        : [];
      return;
    }
    // Ensure `select` values are present in the options
    if (type.startsWith('select') && options) {
      if (type === 'select-multiple') {
        if (!Array.isArray(value)) value = [];
        // Narrowed by hand: `Array.isArray` cannot tell the union's two array-valued kinds apart, and this branch is reached only for `select-multiple`.
        else value = (value as Array<Id>).filter((v) => options.some((o) => o.id === v));
      } else {
        if (!value || !options.some((o) => o.id === value)) value = undefined;
      }
    }
  }

  ////////////////////////////////////////////////////////////////////
  // Keyboard navigation
  ////////////////////////////////////////////////////////////////////

  /** The rendered part that holds the field focus returns to. Undefined for the kinds that render no such part. */
  let focusablePart: MultilingualTextPart | MultipleTextPart | RankingInput | SelectMultiplePart | undefined = $state();

  /**
   * Return focus to the main input after the translations of a multilingual item have been revealed.
   */
  function refocus(): void {
    focusablePart?.focus();
  }

  /** The one control of a kind that renders exactly one. */
  let control: HTMLInputElement | HTMLTextAreaElement | undefined = $state();
  /** The combobox of the `select` kind. */
  let selectControl: Select | undefined = $state();

  /** Whether the input is one of the single-line text kinds, whose field is bound to `fieldText`. */
  const isTextKind = $derived(type === 'text' || type === 'url' || type === 'email');
  /** The text in the field of a single-line text kind: the value, or what the user has typed since the value last changed. */
  let fieldText = $derived(fieldTextOf(value));

  // The binding keeps text typed before the page's script ran, which reached no handler: it is taken in as a commit once the input is mounted.
  onMount(() => {
    if (isTextKind && control instanceof HTMLInputElement && control.value !== fieldTextOf(value))
      handleChange({ currentTarget: control });
  });

  function fieldTextOf(current: unknown): string {
    return typeof current === 'string' ? current : '';
  }

  /** The number in the field of the `number` kind: the value, or what the user has entered since the value last changed. Bound rather than given as an attribute, so that the field is not written while the user steps it: a write replaces the change a screen reader would announce. */
  let fieldNumber = $derived(typeof value === 'number' ? value : null);

  /**
   * Move focus to the control, or for a kind with several controls to its main one.
   */
  export function focus(): void {
    if (control) control.focus();
    else if (selectControl) selectControl.focus();
    else refocus();
  }

  /**
   * Whether the one control of the input reports its entry valid.
   * @returns The control's own `checkValidity()`, or `false` for a kind that renders no single control.
   */
  export function checkValidity(): boolean {
    return control?.checkValidity() ?? false;
  }

  ////////////////////////////////////////////////////////////////////
  // Handle value updates
  ////////////////////////////////////////////////////////////////////

  /**
   * Called internally whenever an input's value changes.
   */
  async function handleChange(
    {
      currentTarget
    }: {
      currentTarget: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    },
    locale?: string
  ): Promise<void> {
    if (textareaCommit.isPending) {
      textareaCommit.flush();
      return;
    }
    ensureValue();
    // We use strong assertions below, because we've already checked the validity of `options`, `value` etc. earlier

    // Any multilingual inputs
    if (multilingual) {
      if (locale) (value as LocalizedString)[locale] = currentTarget.value;
      else log.debug('Multilingual handleChange called without locale!');

      // Boolean
    } else if (currentTarget instanceof HTMLInputElement && currentTarget.type === 'checkbox') {
      value = currentTarget.checked;

      // Image
    } else if (currentTarget instanceof HTMLInputElement && currentTarget.type === 'file') {
      const file = currentTarget.files?.[0];
      if (!file || !file.type.startsWith('image/')) return handleError('components.input.error.invalidFile');
      if (maxFilesize && file.size > maxFilesize)
        return handleError('components.input.error.oversizeFile', { maxFilesize: maxFilesizeInMB });
      const reader = new FileReader();
      const success = await new Promise<boolean>((resolve) => {
        isLoading = true;
        reader.onload = () => {
          value = reader.result
            ? ({
                url: `${new URL(reader.result.toString())}`,
                file
              } as ImageWithFile)
            : undefined;
          isLoading = false;
          resolve(true);
        };
        reader.readAsDataURL(file);
      }).catch(() => false);
      if (!success) return handleError('components.input.error.fileLoadingError');
    } else if (type === 'url' && validate) {
      // Only update the value if it's an empty string or a valid URL
      const currentValue = currentTarget.value.replaceAll(/\s+/g, '');
      if (currentValue == '') {
        value = '';
      } else {
        const url = checkUrl(currentValue);
        if (url == null) return handleError('components.input.error.invalidUrl');
        value = url;
      }
    } else if (type === 'email' && validate) {
      // Only update the value if it's an empty string or a valid email
      const currentValue = currentTarget.value.trim();
      if (currentValue === '') {
        value = '';
      } else {
        if (!isEmailLike(currentValue)) return handleError('components.input.error.invalidEmail');
        value = currentValue;
      }

      // Number — coerce the DOM string value to a real JS number (or undefined when cleared).
    } else if (type === 'number' && currentTarget instanceof HTMLInputElement) {
      // An entry the browser cannot read as a number is refused, as an invalid URL is, rather than taken for a cleared field.
      if (currentTarget.validity.badInput) return handleError('components.input.error.invalidNumber');
      // `valueAsNumber` is NaN for an empty field — map that to a cleared value.
      const numericValue = currentTarget.valueAsNumber;
      if (min != null && numericValue < min)
        return handleError('components.input.error.numberTooSmall', { min: formatNumber(min) });
      if (max != null && numericValue > max)
        return handleError('components.input.error.numberTooLarge', { max: formatNumber(max) });
      value = Number.isNaN(numericValue) ? undefined : numericValue;

      // All other types
    } else {
      if (type === 'date' && currentTarget instanceof HTMLInputElement && currentTarget.validity.badInput)
        return handleError('components.input.error.invalidDate');
      value = currentTarget.value;
    }
    error = undefined;
    onChange?.(value);
  }

  /**
   * Called on every edit of a text-like control: an edit clears the error, whoever set it, and reaches an `oninput` the caller gave. A single-line text kind with `commitOn: 'input'` also takes the text in as typed and reports it, without the judgement a commit makes.
   */
  function handleInput(event: Event & { currentTarget: EventTarget & (HTMLInputElement | HTMLTextAreaElement) }): void {
    error = undefined;
    if (isTextKind && commitOn === 'input' && event.currentTarget instanceof HTMLInputElement) {
      value = event.currentTarget.value;
      onChange?.(value);
    } else if (commitsWhileTyping && type === 'textarea') {
      textareaCommit.type(event.currentTarget.value, onChange);
    }
    restProps.oninput?.(event);
  }

  /**
   * Called on every edit of a multilingual field: an edit clears the error and reaches an `oninput` the caller gave. A textarea that commits while typing keeps the text of the edited locale as typed and schedules its report.
   */
  function handleMultilingualInput(
    event: Event & { currentTarget: HTMLInputElement | HTMLTextAreaElement },
    locale: string
  ): void {
    error = undefined;
    restProps.oninput?.(event as Parameters<NonNullable<typeof restProps.oninput>>[0]);
    if (!commitsWhileTyping) return;
    const pending = textareaCommit.pendingText;
    textareaCommit.type(
      { ...(typeof pending === 'object' ? pending : {}), [locale]: event.currentTarget.value },
      onChange
    );
  }

  ////////////////////////////////////////////////////////////////////
  // Textarea commit while typing
  ////////////////////////////////////////////////////////////////////

  /** Whether a textarea kind reports its text while the user types. */
  const commitsWhileTyping = $derived(commitOn === 'input' && type.startsWith('textarea'));
  /** The text typed since the last report, which the field shows while a report is pending, and its report to the `onChange` read when it was typed. */
  const textareaCommit = createTextareaCommit({
    delayMs: TEXTAREA_COMMIT_DELAY_MS,
    commit: (typed, report) => {
      value =
        typeof typed === 'string'
          ? typed
          : ({ ...(isLocalizedString(value) ? (value as LocalizedString) : {}), ...typed } as LocalizedString);
      error = undefined;
      report?.(value);
    }
  });

  /**
   * Called by the multi-text row list, which owns its own rows and emits the whole collection.
   */
  function handleMultipleTextChange(next: Array<string> | Array<LocalizedString>): void {
    value = next;
    error = undefined;
    onChange?.(value);
  }

  ////////////////////////////////////////////////////////////////////
  // The password kind
  ////////////////////////////////////////////////////////////////////

  /** Whether the password kind shows what was typed. It starts `false`, so that the server renders the control masked. */
  let passwordRevealed = $state(false);

  /**
   * Called on every edit of the password control, and for text typed before the page's script ran.
   */
  function handlePasswordEdit(next: string): void {
    value = next;
    onChange?.(value);
  }

  /**
   * Show or hide what was typed. For a pointer press, then focus the control with the caret at the end, so that no engine selects the entry; a press from the keyboard leaves focus on the button, which a browser reports as a click whose `detail` is `0`.
   * @param options.focusControl - Whether to focus the control afterwards: `true` for a pointer press.
   */
  function togglePasswordRevealed({ focusControl }: { focusControl: boolean }): void {
    passwordRevealed = !passwordRevealed;
    flushSync();
    if (!focusControl || !(control instanceof HTMLInputElement)) return;
    const end = control.value.length;
    control.focus();
    control.setSelectionRange(end, end);
  }

  ////////////////////////////////////////////////////////////////////
  // The colour kind
  ////////////////////////////////////////////////////////////////////

  /** A typed colour: three or six hexadecimal digits, with or without the leading `#`. Narrower than `toHexColor`, which also reads functional notation. */
  const TYPED_COLOR_REGEX = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
  /** Where the platform picker opens when there is no colour. */
  const COLOR_PICKER_START = '#808080';

  /** The text of the hex field while it holds an entry that was refused. */
  let refusedColorText: string | undefined = $state();
  /** The committed colour as lowercase `#rrggbb`, or `undefined` when there is none or the value is not a colour. The swatch is painted from this alone. */
  const committedColor = $derived(type === 'color' && typeof value === 'string' ? toHexColor(value) : undefined);

  /**
   * Called when the hex field is committed. An entry that is not a hex colour stays in the field and changes neither the value nor the swatch.
   */
  function handleColorTextChange({ currentTarget }: { currentTarget: HTMLInputElement }): void {
    const text = currentTarget.value.trim();
    const color = TYPED_COLOR_REGEX.test(text) ? toHexColor(text) : undefined;
    if (text !== '' && !color) {
      refusedColorText = currentTarget.value;
      return handleError('components.input.error.invalidColor');
    }
    // Written by hand: the field's bound expression does not change when the committed colour is entered again in another form.
    currentTarget.value = color ?? '';
    commitColor(color);
  }

  /**
   * Called when a colour is chosen in the platform picker.
   */
  function handleColorPick({ currentTarget }: { currentTarget: HTMLInputElement }): void {
    const color = toHexColor(currentTarget.value);
    if (color) commitColor(color);
  }

  function commitColor(color: string | undefined): void {
    value = color;
    refusedColorText = undefined;
    error = undefined;
    onChange?.(value);
  }

  /**
   * Called when an option is chosen in the combobox of the `select` kind.
   */
  function handleSelectChange(id: Id | undefined): void {
    value = id || undefined;
    error = undefined;
    onChange?.(value);
  }

  /** Called with the new ranking after every action of the `ranking` kind. */
  function handleRankingChange(ids: Array<Id>): void {
    value = ids;
    error = undefined;
    onChange?.(value);
  }

  /** Called when an option is selected in the combobox of `select-multiple`: adds it through the selection, last when `ordered`, else in the order of `options`. The selection refuses one over `maxItems`, which leaves the value valid and is therefore no error. */
  function handleAddOption(id: Id): void {
    error = undefined;
    selection.add(id);
  }

  /** Called when a selected option is removed in `select-multiple`. The part moves focus and announces the removal. */
  function handleRemoveOption(id: Id): void {
    error = undefined;
    selection.remove(id);
  }

  /** Called when a selected option of `select-multiple` is moved: moves it one place up or down, doing nothing at an end or when the input is not `ordered`. */
  function handleMoveOption(id: Id, direction: 'up' | 'down'): void {
    error = undefined;
    selection.moveBy(id, direction === 'up' ? -1 : 1);
  }

  function handleMoveOptionTo(id: Id, index: number): void {
    error = undefined;
    selection.move(id, index);
  }

  ////////////////////////////////////////////////////////////////////
  // Errors
  ////////////////////////////////////////////////////////////////////

  function handleError(key: TranslationKey, payload?: TranslationsPayload): void {
    error = t(key, payload);
  }

  function formatNumber(number: number): string {
    return new Intl.NumberFormat(ctx.locale).format(number);
  }

  /** The error repeated, with the field it belongs to, for a screen reader that has moved on to another control. */
  let errorFollowUp = $state('');

  // An error that appears as focus leaves the control, as one judged when the entry is committed with Tab, is put into the assertive region while the screen reader reads the next control, which talks over it. When focus has moved by the time it has settled, the error is repeated with the field's name in a polite region, which the screen reader reads once it has finished with the control it is on.
  $effect(() => {
    const shown = error;
    errorFollowUp = '';
    if (!shown) return;
    const focused = document.activeElement;
    const timer = setTimeout(() => {
      if (error === shown && document.activeElement !== focused)
        errorFollowUp =
          typeof label === 'string' && label ? t('components.input.errorWithLabel', { label, error: shown }) : shown;
    }, ANNOUNCEMENT_DELAY_MS);
    return () => clearTimeout(timer);
  });
</script>

{#snippet mark(name: 'required' | 'locked')}
  <span class="ms-4 inline-flex align-middle {name === 'required' ? 'text-warning' : 'text-secondary'}"><Icon {name} size="sm" class={iconBadgeClass} /><span class="sr-only">{t(`common.${name}`)}</span></span>
{/snippet}
{#snippet marks()}
  {#if showRequired}{@render mark('required')}{/if}
  {#if locked}{@render mark('locked')}{/if}
{/snippet}

<!-- Add containerProps to the outer container and set styles for it -->
<div
  {...concatClass(containerProps ?? {}, cn('w-full flex flex-col items-stretch', joinIndex !== undefined && overlapClass(joinIndex)))}
  style:--inputBgColor={onShadedBg ? 'var(--color-base-100)' : 'var(--color-base-200)'}>
  <!-- The label above the input, with the marks after it. With `hideLabel` it is for screen readers alone, and the placeholder shows it. -->
  <div class={isLabelHidden ? 'sr-only' : cn(labelLookClass[bed.knobs.look as 'grey'], showRequired && 'text-warning')}>
    <label id="{effectiveId}-label" for={isMultipleText || multilingual || type === 'ranking' ? undefined : type === 'image' ? `${effectiveId}-image-label` : effectiveId}>{label}</label>
    {#if !isLabelHidden}{@render marks()}{/if}
  </div>

  <!-- 1. The multi-text row list -->
  {#if isMultipleText}
    <MultipleTextPart
      bind:this={focusablePart}
      id={effectiveId}
      value={value as Array<string> | Array<LocalizedString> | null | undefined}
      {multilingual}
      {isTranslationsVisible}
      disabled={isDisabled}
      {minItems}
      {maxItems}
      {describedBy}
      {translationInfoId}
      invalid={!!error}
      onChange={handleMultipleTextChange} />

    <!-- 2. Multilingual text inputs and textareas -->
  {:else if multilingual}
    <MultilingualTextPart
      bind:this={focusablePart}
      id={effectiveId}
      type={type as 'text-multilingual' | 'textarea-multilingual'}
      {value}
      {placeholder}
      disabled={isDisabled}
      {isTranslationsVisible}
      requiredLocale={effectiveRequiredLocale}
      {describedBy}
      {translationInfoId}
      invalid={!!error}
      {restProps}
      pendingText={typeof textareaCommit.pendingText === 'object' ? textareaCommit.pendingText : undefined}
      onChange={handleChange}
      onInput={handleMultilingualInput} />

    <!-- 3. Single-language textareas -->
  {:else if type === 'textarea'}
    <div class="relative flex flex-col items-stretch">
      <!-- The actual textarea -->
      <textarea
        bind:this={control}
        id={effectiveId}
        aria-labelledby="{effectiveId}-label"
        {...controlAria}
        {placeholder}
        disabled={isDisabled}
        rows="4"
        {...concatClass(restProps, cn(textareaClass, 'block'))}
        onchange={handleChange}
        oninput={handleInput}
        value={typeof textareaCommit.pendingText === 'string' ? textareaCommit.pendingText : `${value}`}></textarea>
    </div>

    <!-- 4. Select multiple -->
  {:else if type === 'select-multiple'}
    <SelectMultiplePart
      bind:this={focusablePart}
      id={effectiveId}
      {label}
      {placeholder}
      disabled={isDisabled}
      {locked}
      {required}
      {describedBy}
      invalid={!!error}
      {options}
      selectedOptions={selection.selected}
      unselectedOptions={selection.pool}
      {limitText}
      {ordered}
      {restProps}
      {onShadedBg}
      onAddOption={handleAddOption}
      onRemoveOption={handleRemoveOption}
      onMoveOption={handleMoveOption}
      onMoveOptionTo={handleMoveOptionTo} />

    <!-- 5. Ranking. The group takes neither `aria-required` nor `aria-invalid`: the badge and the error description carry them. -->
  {:else if type === 'ranking'}
    <RankingInput
      bind:this={focusablePart}
      id={effectiveId}
      {label}
      options={options ?? []}
      minSelections={minItems}
      maxSelections={maxItems}
      value={value as Array<Id>}
      disabled={isDisabled}
      {locked}
      {describedBy}
      {warnUnmetConstraint}
      {rangeLabels}
      {onShadedBg}
      aria-labelledby="{effectiveId}-label"
      onChange={handleRankingChange} />

    <!-- 6. Image input -->
  {:else if type === 'image'}
    <ImagePart
      id={effectiveId}
      {label}
      {value}
      {isLoading}
      disabled={isDisabled}
      {locked}
      {showRequired}
      {describedBy}
      invalid={!!error}
      action={imageAction}
      {accept}
      fit={imageFit}
      name={restProps.name ?? undefined}
      {form}
      onChange={handleChange} />

    <!-- 7. Boolean: the switch, and its state in words -->
  {:else if type === 'boolean'}
    <div class="min-h-touch flex items-center {bed.knobs.look === 'grey' ? 'ms-md' : ''}">
      <input
        bind:this={control}
        type="checkbox"
        id={effectiveId}
        {...controlAria}
        disabled={isDisabled}
        {...concatClass(restProps, 'toggle toggle-primary vaa-control-edge')}
        checked={!!value}
        onchange={handleChange} />
      <span class="ms-sm" aria-hidden="true">{t(value ? 'common.answer.yes' : 'common.answer.no')}</span>
    </div>

    <!-- 8. Other single-row inputs -->
  {:else}
    <div class={cn('relative', type === 'select' && '*:max-w-none')}>
      {#if shrinks && fieldTextOf(value)}
        <span aria-hidden="true" class={insideLabelClass.slight}>{label}</span>
      {/if}
          <!-- 7.2 Select: the combobox, named by the label beside it, whose prompt is its placeholder -->
        {#if type === 'select'}
          {#if options?.length}
            <Select
              bind:this={selectControl}
              id={effectiveId}
              aria-labelledby="{effectiveId}-label"
              {...controlAria}
              {...concatClass(restProps as HTMLAttributes<HTMLElement>, selectClass)}
              placeholder={placeholder || t('components.input.selectOne')}
              {options}
              selected={typeof value === 'string' ? value : ''}
              autocomplete="on"
              autoSelectSingle={false}
              disabled={isDisabled}
              {onShadedBg}
              onChange={handleSelectChange} />
          {:else}
            <ErrorMessage message={t('error.general')} />
          {/if}

          <!-- 7.3 Colour: a hex text field, and the platform picker laid over a decorative swatch -->
        {:else if type === 'color'}
          {#if isDisabled && !committedColor}
            <div class={cn(fieldClass, 'flex items-center text-secondary')}>{t('components.input.noColor')}</div>
          {:else}
            <input
              bind:this={control}
              type="text"
              id={effectiveId}
              {...controlAria}
              disabled={isDisabled}
              maxlength="7"
              spellcheck="false"
              autocapitalize="off"
              autocomplete="off"
              {...concatClass(restProps, fieldClass)}
              style:padding-inline-end={endPadding(markCount + (type === 'password' || type === 'color' ? 1 : 0))}
              value={refusedColorText ?? committedColor ?? ''}
              onchange={handleColorTextChange} />
          {/if}

          <!-- 7.4 The single-line text kinds: text, url, email -->
        {:else if isTextKind}
          <input
            bind:this={control}
            bind:value={() => fieldText, (next: string) => (fieldText = next)}
            {type}
            id={effectiveId}
            {...controlAria}
            disabled={isDisabled}
            placeholder={effectivePlaceholder}
            {...concatClass(restProps, cn(fieldClass, isLabelHidden && 'placeholder:text-secondary placeholder:opacity-100', shrinks && 'h-[3.25rem]', shrinks && fieldTextOf(value) && tallInputClass.slight, joinIndex !== undefined && cornerClass(joinIndex, 2)))}
              style:padding-inline-end={endPadding(markCount + (type === 'password' || type === 'color' ? 1 : 0))}
            onchange={handleChange}
            oninput={handleInput} />

          <!-- 7.5 The password kind: the control, and the button that shows and hides what was typed -->
        {:else if type === 'password'}
          <input
            bind:this={control}
            bind:value={() => fieldTextOf(value), handlePasswordEdit}
            type={passwordRevealed ? 'text' : 'password'}
            id={effectiveId}
            {...controlAria}
            disabled={isDisabled}
            placeholder={effectivePlaceholder}
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            {...concatClass(restProps, cn(fieldClass, isLabelHidden && 'placeholder:text-secondary placeholder:opacity-100', shrinks && 'h-[3.25rem]', shrinks && fieldTextOf(value) && tallInputClass.slight, joinIndex !== undefined && cornerClass(joinIndex, 2)))}
              style:padding-inline-end={endPadding(markCount + (type === 'password' || type === 'color' ? 1 : 0))}
            oninput={handleInput} />

          <!-- 7.6 Number -->
        {:else if type === 'number'}
          <input
            bind:this={control}
            bind:value={() => fieldNumber, (next: number | null) => (fieldNumber = next)}
            type="number"
            {min}
            {max}
            id={effectiveId}
            {...controlAria}
            disabled={isDisabled}
            {placeholder}
            {...concatClass(restProps, fieldClass)}
              style:padding-inline-end={endPadding(markCount + (type === 'password' || type === 'color' ? 1 : 0))}
            onchange={handleChange}
            oninput={handleInput} />

          <!-- 7.7 All other inputs: date -->
        {:else}
          <input
            bind:this={control}
            {type}
            id={effectiveId}
            {...controlAria}
            disabled={isDisabled}
            {placeholder}
            {...concatClass(restProps, fieldClass)}
              style:padding-inline-end={endPadding(markCount + (type === 'password' || type === 'color' ? 1 : 0))}
            {value}
            onchange={handleChange}
            oninput={handleInput} />
        {/if}

      <!-- Inside the field at its end: the marks, then what the field is operated with -->
      {#if markCount || type === 'password' || (type === 'color' && !(isDisabled && !committedColor))}
        <div class={fieldEndClass}>
          {#if isLabelHidden}{@render marks()}{/if}
          {#if type === 'password'}          <Button
            type="button"
            variant="icon"
            class={tightButtonClass}
            text={t('components.passwordInput.showPassword')}
            icon={passwordRevealed ? 'hide' : 'show'}
            aria-pressed={passwordRevealed}
            disabled={isDisabled}
            data-testid="password-field-toggle"
            onmousedown={(event: MouseEvent) => event.preventDefault()}
            onclick={(event: MouseEvent) => togglePasswordRevealed({ focusControl: event.detail !== 0 })} />{:else if type === 'color' && !(isDisabled && !committedColor)}            <!-- The picker is transparent, so its wrapper shows the focus ring -->
            <span
              class="min-h-touch min-w-touch pointer-events-auto relative flex items-center justify-center rounded-full focus-within:ring focus-within:ring-offset-2">
              <span
                aria-hidden="true"
                class="border-md border-secondary h-24 w-24 rounded-full"
                class:border-dashed={!committedColor}
                style:background-color={committedColor}></span>
              <input
                type="color"
                id="{effectiveId}-picker"
                aria-labelledby="{effectiveId}-label {effectiveId}-picker-label"
                aria-describedby={controlAria['aria-describedby']}
                aria-invalid={controlAria['aria-invalid']}
                disabled={isDisabled}
                class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={committedColor ?? COLOR_PICKER_START}
                onchange={handleColorPick} />
              <span id="{effectiveId}-picker-label" class="sr-only">{t('components.input.colorPicker')}</span>
            </span>
{/if}
        </div>
      {/if}
    </div>
  {/if}

  <!-- Error messages -->

  <LiveErrorMessage
    message={error}
    id="{effectiveId}-error"
    data-testid={errorTestId}
    data-reason={errorReason}
    class="my-sm text-center" />
  <div class="sr-only" aria-live="polite" aria-atomic="true" data-testid="input-error-follow-up">{errorFollowUp}</div>

  <!-- Optional elements below the form widgets -->

  {#if (multilingual && locales.length > 1) || effectiveInfo}
    <!-- If both info and the multilingual button are shown, they're arranged side by side -->
    <div
      class="gap-md flex {multilingual ? 'flex-row flex-wrap items-start justify-end gap-y-0' : 'flex-col'}">
      {#if effectiveInfo || shownMultilingualInfo}
        <!-- pt-4 aligns the info more nicely with the multilingual button. The translation info is a description of its own, which only the displayed locale's field names, and only while the translations are hidden. -->
        <div class="{infoClass} {multilingual ? 'pt-4 basis-[12rem]' : ''} grow">
          {#if effectiveInfo}<span id="{effectiveId}-info">{effectiveInfo}</span>{/if}
          {#if shownMultilingualInfo}<span id="{effectiveId}-translation-info">{shownMultilingualInfo}</span
            >{/if}
        </div>
      {/if}
      {#if multilingual && locales.length > 1}
        <Button
          type="button"
          data-testid="multilingual-toggle"
          text={isTranslationsVisible ? t('components.input.hideTranslationsLabel') : t('components.input.showTranslations')}
          aria-expanded={isTranslationsVisible}
          icon={isTranslationsVisible ? 'hide' : 'language'}
          class="!w-auto"
          onclick={handleToggleTranslations} />
      {/if}
    </div>
  {/if}
</div>
