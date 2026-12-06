<!--
@component A group of radios that asks for one choice: a `<fieldset>` named by its `<legend>`, one `Radio` per option, each in a block of its own, and the group's error under the options. Content of the caller's can be shown under the chosen option, inside its block.

Nothing is chosen until the user chooses or the caller writes `selected`. Choosing an option clears the error.

### Properties

- `legend`: The text of the group's `<legend>`, which names the group.
- `name`: The name the group's radios share.
- `options`: The options, in the order they are shown, each a `value` and its `label`.
- `selected`: Bindable: The chosen option's value.
- `error`: Bindable: The message shown under the options while the group is in error. Cleared when an option is chosen.
- `option`: What is shown under the chosen option, inside that option's block. Rendered for the chosen option alone.
- `onchoose`: Called with the option's value each time the user chooses an option, after the error is cleared.
- `id`: The id of the fieldset. The error takes the id `<id>-error`. Default: a generated id
- `legendProps`: Any attributes of the `<legend>`. A `class` is merged with the legend's own classes.
- `optionProps`: Any attributes of an option's block, given per option.
- `radioProps`: Any further props of an option's `Radio`, given per option.
- `errorTestId`: The `data-testid` of the error.
- Any valid attributes of a `<fieldset>` element. A `class` is merged with the fieldset's own classes.

### Bindable functions

- `focusFirst`: Set focus to the first radio.

### Accessibility

- The group is a `<fieldset>` named by its `<legend>`, with native radios and no added role.
- The radios share one `name`, so the group is one tab stop. The group handles the keys itself, so they work the same in every browser, whatever content is open under the chosen option: the arrow keys move to the next or previous option and choose it, wrapping at either end, Home and End move to the first and last option, and Space chooses the focused option. Enter chooses it too when the radios belong to no form; in a form, Enter is left to submit it.
- Content under the chosen option follows its radio in the document, so its first field is the next tab stop. Choosing an option moves no focus.
- Each radio is named by its option's text, through a label that covers the whole row.
- The error has `role="alert"` and is named as the fieldset's description, after whatever the caller named in `aria-describedby`.

### Usage

```tsx
<RadioGroup
  bind:this={typeGroup}
  bind:selected={selectedType}
  bind:error={typeError}
  legend={t('contestantApp.register.identityProvider.types.legend')}
  name="entityType"
  options={typeOptions} />
```
-->

<script lang="ts" generics="TValue extends string">
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { concatClass, getUUID } from '#lib/utils/components.ts';
  import Radio from './Radio.svelte';
  import type { RadioGroupProps } from './RadioGroup.type';

  let {
    legend,
    name,
    options,
    selected = $bindable(),
    error = $bindable(),
    option,
    onchoose,
    id: idProp = undefined,
    legendProps = {},
    optionProps,
    radioProps,
    errorTestId,
    'aria-describedby': describedByProp = undefined,
    ...restProps
  }: RadioGroupProps<TValue> = $props();

  export function focusFirst(): void {
    fieldset?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
  }

  // Generated once, so that the id is the same on every read.
  const fallbackId = getUUID();
  const id = $derived(idProp ?? fallbackId);
  const errorId = $derived(`${id}-error`);

  let fieldset: HTMLFieldSetElement | undefined = $state();

  /** What describes the group: whatever the caller named, then the error while it is rendered. */
  const describedBy = $derived([describedByProp, error ? errorId : undefined].filter(Boolean).join(' ') || undefined);

  function handleChoose(value: TValue): void {
    error = undefined;
    onchoose?.(value);
  }

  /**
   * Choose an option and focus its radio.
   * @param radio - The option's radio.
   */
  function chooseRadio(radio: HTMLInputElement): void {
    radio.focus();
    if (radio.checked) return;
    selected = radio.value as TValue;
    handleChoose(radio.value as TValue);
  }

  /**
   * Move between and choose the options with the keyboard.
   * @param event - The keyboard event on one of the group's radios.
   */
  function handleKeydown(event: KeyboardEvent): void {
    const radio = event.target as HTMLElement;
    if (!(radio instanceof HTMLInputElement) || radio.type !== 'radio' || radio.name !== name) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const radios = [
      ...(fieldset?.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(name)}"]`) ?? [])
    ].filter((other) => !other.disabled);
    const current = radios.indexOf(radio);
    if (current < 0) return;
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        next = (current + 1) % radios.length;
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        next = (current - 1 + radios.length) % radios.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = radios.length - 1;
        break;
      case 'Enter':
        if (radio.form) return;
        next = current;
        break;
      default:
        return;
    }
    event.preventDefault();
    chooseRadio(radios[next]);
  }
</script>

<!-- The keys are those of the radios inside, which bubble to the fieldset. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<fieldset
  bind:this={fieldset}
  {id}
  onkeydown={handleKeydown}
  aria-describedby={describedBy}
  {...concatClass(restProps, 'flex w-full min-w-0 flex-col gap-md')}>
  <legend {...concatClass(legendProps, 'font-bold')}>{legend}</legend>
  {#each options as { value, label } (value)}
    <div {...optionProps?.(value)}>
      <Radio
        {...radioProps?.(value)}
        bind:group={selected}
        {name}
        {value}
        {label}
        onchange={() => handleChoose(value)} />
      {#if option && selected === value}
        {@render option(value)}
      {/if}
    </div>
  {/each}
  {#if error}
    <ErrorMessage inline message={error} id={errorId} role="alert" data-testid={errorTestId} />
  {/if}
</fieldset>
