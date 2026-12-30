<!--@component

# Form field

One labelled control of an Admin form: the label, the control, an optional hint and an optional error, the hint and the error tied to the control by `aria-describedby`.

- `type` chooses the control: a text-like `input` (`text`, `email`, `url`, `search`, `date`, `number`), a `select` with the caller's options, a `textarea`, a `file` input or a `checkbox`, whose label sits beside the box.
- While `error` is non-empty the control has `aria-invalid="true"` and the error is shown below it with a warning icon.
- `required` sets the native attribute and shows a visible marker after the label; it is hidden from assistive technology, which announces the attribute.
- Every other property, `name` and `data-testid` included, goes to the control, not to the wrapper.

### Properties

- `type`: the control to render.
- `label`: the visible label.
- `hint`: a sentence below the control.
- `error`: the field's error.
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
    'aria-invalid': error ? ('true' as const) : undefined
  });

  /** `aria-required` is added where the native attribute alone is not announced consistently. */
  const ariaRequired = $derived(required ? ('true' as const) : undefined);

  function handleFocus(event: FocusEvent & { currentTarget: EventTarget & FormFieldControlElement }): void {
    const control = event.currentTarget;
    if (selectOnFocus && !(control instanceof HTMLSelectElement)) control.select();
    onfocus?.(event);
  }

  const inputClass = 'input w-full min-h-touch vaa-control-edge';
</script>

<div {...concatClass(containerProps, 'flex flex-col gap-xs')}>
  {#if type === 'checkbox'}
    <label for={id} class={cn('label min-h-touch gap-sm cursor-pointer justify-start', labelClass)}>
      <input
        {...concatClass(restProps, 'checkbox checkbox-primary')}
        {...controlAria}
        {id}
        type="checkbox"
        {required}
        bind:checked
        onfocus={handleFocus} />
      {label}
      {#if required}<RequiredMark />{/if}
    </label>
  {:else}
    <label for={id} class={cn('font-bold', labelClass)}>
      {label}
      {#if required}<RequiredMark />{/if}
    </label>
    {#if type === 'select'}
      <select
        {...concatClass(restProps, 'select w-full min-h-touch vaa-control-edge')}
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
        {...concatClass(restProps, 'textarea w-full vaa-control-edge')}
        {...controlAria}
        {id}
        {rows}
        {required}
        aria-required={ariaRequired}
        bind:value
        onfocus={handleFocus}></textarea>
    {:else if type === 'file'}
      <input
        {...concatClass(restProps, 'file-input w-full min-h-touch vaa-control-edge')}
        {...controlAria}
        {id}
        type="file"
        {required}
        onfocus={handleFocus} />
    {:else if type === 'number'}
      <input
        {...concatClass(restProps, inputClass)}
        {...controlAria}
        {id}
        type="number"
        {required}
        bind:value
        onfocus={handleFocus} />
    {:else if suffix}
      <label for={id} class={cn(inputClass, 'cursor-text gap-0')}>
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
        {...concatClass(restProps, inputClass)}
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
