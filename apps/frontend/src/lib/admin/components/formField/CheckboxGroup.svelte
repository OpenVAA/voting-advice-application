<!--@component

# Checkbox group

A list of checkboxes in a `<fieldset>` named by its `<legend>`, each posting its `value` under the group's `name`.

- An optional first row checks or clears every option that is not disabled, and is indeterminate while only some of them are checked.
- With `scrollable`, the options scroll in a region capped at half the viewport's height that takes focus, so a keyboard user can scroll it; the select-all row stays above it.
- A hint and an error are shown below the legend and tied to the fieldset by `aria-describedby`; the error is an alert.
- The caller holds the checked values in the bindable `selected` and gets each new list through `onChange`.

### Properties

- `legend`: the group's legend.
- `options`: `{ value, label, disabled?, id?, testId?, rowTestId? }` per checkbox; `id` and `testId` go on the checkbox, `rowTestId` on the label row that holds it.
- `selected`: the checked values, bindable. Default: `[]`
- `name`: the `name` of every checkbox.
- `selectAll`: `{ label, testId? }` of the select-all row. Without it, there is none.
- `scrollable`: scroll the options in a capped region. Default: `false`
- `hint`, `error`: a hint and an error below the legend.
- `id`: the base of the legend's, hint's and error's ids. Default: `$props.id()`
- `onChange`: called with the new values after every change.
- `legendClass`: classes of the legend.
- `aria-describedby`: more ids describing the group, such as a note the caller shows after it; added after the hint's and the error's.
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<CheckboxGroup
  legend={t('adminApp.questionInfo.questions')}
  options={questions.map((q) => ({ value: q.id, label: q.text }))}
  name="questionIds"
  scrollable
  selectAll={{ label: t('adminApp.questionInfo.selectAll') }}
  bind:selected={questionIds} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import type { CheckboxGroupProps } from './CheckboxGroup.type';

  const uid = $props.id();

  let {
    legend,
    options,
    selected = $bindable([]),
    name,
    selectAll,
    scrollable = false,
    hint,
    error,
    id = uid,
    onChange,
    legendClass,
    'aria-describedby': describedByProp = undefined,
    ...restProps
  }: CheckboxGroupProps = $props();

  const legendId = $derived(`${id}-legend`);
  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);

  const describedBy = $derived(idRefs(hint ? hintId : undefined, error ? errorId : undefined, describedByProp));

  const enabledValues = $derived(options.filter((option) => !option.disabled).map((option) => option.value));
  const checkedEnabled = $derived(enabledValues.filter((value) => selected.includes(value)).length);
  const allChecked = $derived(enabledValues.length > 0 && checkedEnabled === enabledValues.length);
  const someChecked = $derived(checkedEnabled > 0 && checkedEnabled < enabledValues.length);

  let selectAllBox: HTMLInputElement | undefined = $state();

  // `indeterminate` is a property only, with no attribute to bind.
  $effect(() => {
    if (selectAllBox) selectAllBox.indeterminate = someChecked;
  });

  function commit(next: Array<string>): void {
    selected = next;
    onChange?.(next);
  }

  function toggle(value: string): void {
    commit(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
  }

  function toggleAll(): void {
    if (allChecked) commit(selected.filter((value) => !enabledValues.includes(value)));
    else commit([...selected, ...enabledValues.filter((value) => !selected.includes(value))]);
  }

  const rowClass = 'label min-h-touch mx-md cursor-pointer justify-start gap-sm';
  const boxClass = 'checkbox checkbox-primary';
</script>

{#snippet optionRows()}
  {#each options as option (option.value)}
    <label class={rowClass} data-testid={option.rowTestId}>
      <input
        id={option.id}
        type="checkbox"
        class={boxClass}
        {name}
        value={option.value}
        checked={selected.includes(option.value)}
        disabled={option.disabled}
        data-testid={option.testId}
        onchange={() => toggle(option.value)} />
      {option.label}
    </label>
  {/each}
{/snippet}

<fieldset {...concatClass(restProps, 'flex flex-col')} aria-describedby={describedBy}>
  <legend id={legendId} class={cn(labelClass, legendClass)}>{legend}</legend>
  {#if hint}
    <p id={hintId} class="small-info mx-md">{hint}</p>
  {/if}
  {#if error}
    <p id={errorId} role="alert" class="text-error gap-xs mx-md flex items-start text-sm">
      <Icon name="warning" size="sm" aria-hidden="true" />{error}
    </p>
  {/if}
  {#if selectAll}
    <label class={rowClass}>
      <input
        bind:this={selectAllBox}
        type="checkbox"
        class={boxClass}
        checked={allChecked}
        disabled={enabledValues.length === 0}
        data-testid={selectAll.testId}
        onchange={toggleAll} />
      {selectAll.label}
    </label>
  {/if}
  {#if scrollable}
    <!-- svelte-warning: accepted — a list that scrolls must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      role="group"
      class="focus-visible:outline-primary flex max-h-[50vh] flex-col overflow-y-auto focus-visible:outline-2"
      tabindex="0"
      aria-labelledby={legendId}>
      {@render optionRows()}
    </div>
  {:else}
    {@render optionRows()}
  {/if}
</fieldset>
