<!--@component

# Form field

One labelled control of an Admin form: the label, the control, an optional hint and an optional error, the hint and the error tied to the control by `aria-describedby`.

- It has the look of the shared `Input`: the label above, the field filled. The fill is `--inputBgColor`, which a shaded place sets to `var(--color-base-100)`.
- `type` chooses the control: a text-like `input` (`text`, `email`, `url`, `search`, `date`, `number`), a `select` with the caller's options, a `textarea`, a `file` input or a `checkbox`, whose label sits beside the box.
- While `error` is non-empty the control has `aria-invalid="true"` and the error is shown below it with a warning icon.
- `required` sets the native attribute. While a required field is empty its label has the warning colour and a mark after it; the mark is hidden from assistive technology, which announces the attribute.
- Every other property, `name` and `data-testid` included, goes to the control, not to the wrapper.

### Properties

- `type`: the control to render.
- `label`: the visible label.
- `hint`: a sentence below the control.
- `error`: the field's error.
- `invalid`: whether the control is marked invalid, for a field whose error is shown elsewhere. Default: whether there is an `error`
- `required`: whether the field must be filled. Default: `false`
- `id`: the control's id. Default: `$props.id()`
- `value`: the bindable value of every type but `file` and `checkbox`.
- `checked`: the bindable state of a `checkbox`.
- `selectOnFocus`: select the control's text when it takes focus. Default: `false`
- `suffix`: a fixed ending shown greyed out right after what is typed, as the rest of an address, for the text-like types but `number`. It is part of the control's name.
- `rows`: the height of a `textarea`, in lines. Default: `3`
- `labelClass`: classes of the label.
- `aria-describedby`: further descriptions, listed before the hint and the error.
- `containerProps`: attributes of the wrapping `<div>`.
- `children`: the `<option>`s of a `select`.
- Any valid attributes of the control.

### Usage

```tsx
<FormField
  type="email"
  label={t('adminApp.contestants.fields.email')}
  hint={t('adminApp.contestants.fields.emailHint')}
  error={form?.emailError}
  name="email"
  required
  bind:value={email}
  data-testid="admin-contestant-email" />

<FormField type="select" label={t('adminApp.common.filters.election')} name="election" bind:value={election}>
  <option value="">{t('adminApp.common.filters.any')}</option>
</FormField>
```
-->

<script lang="ts">
  import { fieldClass, labelClass as aboveClass, surfaceClass, textareaClass } from '#lib/components/input/shared.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import FieldMessages from './FieldMessages.svelte';
  import RequiredMark from './RequiredMark.svelte';
  import type { FormFieldControlElement, FormFieldProps } from './FormField.type';

  const uid = $props.id();

  let {
    type,
    label,
    hint,
    error,
    invalid = !!error,
    required = false,
    id = uid,
    value = $bindable(),
    checked = $bindable(false),
    selectOnFocus = false,
    rows = 3,
    suffix,
    labelClass,
    'aria-describedby': callerDescribedBy,
    containerProps = {},
    children,
    onfocus,
    ...restProps
  }: FormFieldProps = $props();

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);

  const describedBy = $derived(
    [callerDescribedBy, hint ? hintId : undefined, error ? errorId : undefined].filter(Boolean).join(' ') || undefined
  );

  const controlAria = $derived({
    'aria-describedby': describedBy,
    'aria-invalid': invalid ? ('true' as const) : undefined
  });

  /** `aria-required` is added where the native attribute alone is not announced consistently. */
  const ariaRequired = $derived(required ? ('true' as const) : undefined);

  function handleFocus(event: FocusEvent & { currentTarget: EventTarget & FormFieldControlElement }): void {
    const control = event.currentTarget;
    if (selectOnFocus && !(control instanceof HTMLSelectElement)) control.select();
    onfocus?.(event);
  }

  const isMissing = $derived(
    required && (type === 'checkbox' ? !checked : type !== 'file' && (value ?? '').toString().trim() === '')
  );
</script>

<div {...concatClass(containerProps, 'flex flex-col')}>
  {#if type === 'checkbox'}
    <label
      for={id}
      class={cn(
        'label min-h-touch gap-sm mx-md cursor-pointer justify-start',
        isMissing && 'text-warning',
        labelClass
      )}>
      <input
        {...concatClass(restProps, 'checkbox checkbox-primary')}
        {...controlAria}
        {id}
        type="checkbox"
        {required}
        bind:checked
        onfocus={handleFocus} />
      {label}
      {#if isMissing}<RequiredMark />{/if}
    </label>
  {:else}
    <label for={id} class={cn(aboveClass, isMissing && 'text-warning', labelClass)}>
      {label}
      {#if isMissing}<RequiredMark />{/if}
    </label>
    {#if type === 'select'}
      <select
        {...concatClass(restProps, `${surfaceClass} select ps-md pe-32 min-h-touch w-full max-w-none text-ellipsis`)}
        {...controlAria}
        {id}
        {required}
        aria-required={ariaRequired}
        bind:value
        onfocus={handleFocus}>
        {@render children?.()}
      </select>
    {:else if type === 'textarea'}
      <textarea
        {...concatClass(restProps, textareaClass)}
        {...controlAria}
        {id}
        {rows}
        {required}
        aria-required={ariaRequired}
        bind:value
        onfocus={handleFocus}></textarea>
    {:else if type === 'file'}
      <input
        {...concatClass(restProps, `${surfaceClass} file-input min-h-touch w-full max-w-none`)}
        {...controlAria}
        {id}
        type="file"
        {required}
        onfocus={handleFocus} />
    {:else if type === 'number'}
      <input
        {...concatClass(restProps, fieldClass)}
        {...controlAria}
        {id}
        type="number"
        {required}
        bind:value
        onfocus={handleFocus} />
    {:else if suffix}
      <label for={id} class={cn(fieldClass, 'cursor-text gap-0')}>
        <input
          {...concatClass(restProps, 'max-w-full min-w-[1ch] grow-0 [field-sizing:content]')}
          {...controlAria}
          {id}
          {type}
          {required}
          size={Math.max(String(value ?? '').length, 1)}
          bind:value
          onfocus={handleFocus} />
        <span class="text-secondary shrink-0">{suffix}</span>
      </label>
    {:else}
      <input
        {...concatClass(restProps, fieldClass)}
        {...controlAria}
        {id}
        {type}
        {required}
        bind:value
        onfocus={handleFocus} />
    {/if}
  {/if}
  <FieldMessages {id} {hint} {error} />
</div>
