<!--@component

# Select component with list autocomplete support

Displays a select input with optional autocomplete support.

If there's only one option available, the selected value will be set automatically and a non-interactive 'input' will be displayed, unless `autoSelectSingle` is `false`.

### Properties

- `label`: The accessible name of the control, given as its `aria-label` unless `aria-labelledby` names it. @default `t('components.select.placeholder')`
- `placeholder`: The prompt the control shows while nothing is chosen. @default `label`
- `options`: The list of selectable options. You can provide an array of objects with `id` and `label` properties, or an array of strings in which case the ids will be the same as the labels.
- `selected`: A bindable value for the id of the selected option. @default the only option if there's only one, `undefined` otherwise.
- `onChange`: A callback function triggered when the selection changes.
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default `false`
- `autocomplete`: Controls autocomplete behavior; supported values: `on` or `off`. @default `off`
- `autoSelectSingle`: Whether a single option is chosen automatically and shown as text instead of a control. With `false`, a single option is offered like any number of options. @default `true`
- `disabled`: Whether the control is disabled. A disabled combobox cannot be focused and opens no list. @default `false`
- `aria-labelledby`: Names the control by the elements it lists instead of by `label`.
- Any valid attributes of a `<select>` element (although when `autocomplete` is set to `on`, the props will be passed to a similarly styled `<input>` element), such as `id`, `aria-describedby`, `aria-invalid` and `aria-required`.

### Functions

- `focus()`: Move focus to the control, which opens the list of the combobox.


### Accessibility

In the `autocomplete` mode, the input can be controlled using the keyboard:

- Move between options using the `Up` and `Down` arrow keys. If `Shift` is pressed, the focus moves by 10. The focused option is scrolled into view and outlined.
- Select an option using the `Enter` key
- The focused option is automatically selected when defocusing the input by `Tab`
- Close the list without selecting with `Esc`, keeping focus on the input
- The highlighted option is the input's `aria-activedescendant`, and each option reports whether it is the chosen one with `aria-selected`

The component follows the [WGAI Combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-both/).

### Usage

```tsx
<Select
  label="Select option"
  options={[{ id: '1', label: "Label" }]}
  bind:selected
  autocomplete="on" />
```
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass, getUUID } from '#lib/utils/components.ts';
  import type { Id } from '@openvaa/core';
  import type { SelectProps } from './Select.type';

  let {
    options,
    label,
    placeholder,
    name,
    onShadedBg,
    selected = $bindable(''),
    onChange,
    autocomplete,
    autoSelectSingle = true,
    disabled = false,
    ...restProps
  }: SelectProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Intialization
  ////////////////////////////////////////////////////////////////////

  const id = getUUID();
  const selectedPrefix = '✔︎ ';
  let autocompleteInput: HTMLInputElement | undefined = $state();
  let nativeSelect: HTMLSelectElement | undefined = $state();

  let canonicalOptions = $derived(options.map((o) => (typeof o === 'string' ? { id: o, label: o } : o)));
  /** Whether the only option is chosen automatically and shown as text. */
  let isSingleShownAsText = $derived(autoSelectSingle && canonicalOptions.length === 1);

  // Provide a default label
  let effectiveLabel = $derived(label || t('components.select.placeholder'));
  /** The `aria-label` of the control: none when `aria-labelledby` names it. */
  let ariaLabel = $derived(restProps['aria-labelledby'] ? undefined : effectiveLabel);
  /** The prompt shown while nothing is chosen. */
  let effectivePlaceholder = $derived(placeholder ?? effectiveLabel);

  let inputValue = $state('');
  let isOptionListOpen = $state(false);
  let focusIndex = $state(-1);

  function normalize(text: string): string {
    return text
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  let filteredOptions = $derived(
    canonicalOptions.filter(function (option) {
      return normalize(option.label).includes(normalize(inputValue));
    })
  );

  $effect(() => {
    if (isSingleShownAsText && !selected) {
      handleSelect(canonicalOptions[0]);
    }
  });

  $effect(() => {
    if (!isOptionListOpen || focusIndex > filteredOptions.length - 1) {
      focusIndex = -1;
    }
  });

  // Re-sync the visible `inputValue` whenever `selected` changes externally (e.g., a sibling Select bound to the same `selectedId` was picked, or the parent reset the binding to ''). Without this, the displayed text in siblings stays stale because `inputValue` is only updated by user-driven focus/blur handlers (`closeOptionList` / `handleFocus`). Gated on the listbox being closed so we never interrupt the user mid-type.
  //
  // The body reads/writes `inputValue` inside `untrack` so the effect's dependency set is ONLY {`selected`, `canonicalOptions`, `isOptionListOpen`} — without that, `handleFocus`'s `inputValue = ''` would re-trigger this effect mid-flow and instantly restore the prior label, defeating the clear-for-retyping intent.
  $effect(() => {
    void selected;
    void canonicalOptions;
    if (isOptionListOpen) return;
    untrack(() => {
      const match = selected ? canonicalOptions.find((o) => o.id === selected) : null;
      const next = match ? `${selectedPrefix}${match.label}` : '';
      if (inputValue !== next) inputValue = next;
    });
  });

  ////////////////////////////////////////////////////////////////////
  // Main change handler
  ////////////////////////////////////////////////////////////////////

  /**
   * Called when `selected` changes
   */
  function handleChange(): void {
    onChange?.(selected);
  }

  ////////////////////////////////////////////////////////////////////
  // Handle interactions without autocomplete
  ////////////////////////////////////////////////////////////////////

  /**
   * Called when the non-autocomplete input is clicked to ensure selection of the only option
   */
  function handleClick(): void {
    if (isSingleShownAsText) {
      handleChange();
    }
  }

  ////////////////////////////////////////////////////////////////////
  // Handle interactions with autocomplete
  ////////////////////////////////////////////////////////////////////

  /*
   * The interactions are based on four event handlers which may be triggered by pointer or keyboard in this order:
   * 1. handleFocus (on the text input)
   * 2. handleKeyDown
   * 3. handleSelect
   * 4. handleFocusOut (from the text input or option list)
   */

  /**
   * Move focus to the control, which opens the list of the combobox. Does nothing while the only option is shown as text.
   */
  export function focus(): void {
    if (autocomplete === 'on') autocompleteInput?.focus();
    else nativeSelect?.focus();
  }

  async function handleFocus(): Promise<void> {
    // Clear the input (without changing the selected option)
    inputValue = '';
    // Wait for the value to update before selecting it (for easier overwriting)
    await tick();
    autocompleteInput?.select();
    isOptionListOpen = true;
  }

  function handleKeydown(
    event: KeyboardEvent & {
      currentTarget: EventTarget & HTMLInputElement;
    }
  ): void {
    switch (event.key) {
      case 'Alt':
      case 'Control':
      case 'Meta':
      case 'Shift':
      case 'CapsLock':
      case 'F1':
      case 'F2':
      case 'F3':
      case 'F4':
      case 'F5':
      case 'F6':
      case 'F7':
      case 'F8':
      case 'F9':
      case 'F10':
      case 'F11':
      case 'F12':
        // Don't capture control keys
        return;
      case 'Enter':
        event.preventDefault();
        if (focusIndex >= 0) handleSelect(filteredOptions[focusIndex], 'select');
        break;
      case 'Down':
      case 'ArrowDown':
        event.preventDefault();
        if (openOptionList()) return;
        changeFocusedOptionBy(event.shiftKey ? 10 : 1);
        break;
      case 'Up':
      case 'ArrowUp':
        event.preventDefault();
        if (openOptionList()) return;
        changeFocusedOptionBy(event.shiftKey ? -10 : -1);
        break;
      case 'Esc':
      case 'Escape':
        // Close the list and keep focus on the input. With the list closed the key is left to whatever is around the select.
        if (!isOptionListOpen) return;
        event.preventDefault();
        closeOptionList('select');
        break;
      case 'Tab':
        // Choose the highlighted option, close the list and let the browser move focus on
        if (focusIndex >= 0) handleSelect(filteredOptions[focusIndex], 'none');
        else if (isOptionListOpen) closeOptionList('none');
        break;
      default:
        // Typing opens the list, and the first option is highlighted by default
        isOptionListOpen = true;
        focusIndex = 0;
        break;
    }
  }

  /**
   * Choose an option and close the list.
   * @param option - The option chosen.
   * @param focus - What becomes of the focus, as in `closeOptionList`. Default: `'blur'`
   */
  function handleSelect(option: { id: Id; label: string }, focus: ListCloseFocus = 'blur') {
    selected = option.id;
    handleChange();
    closeOptionList(focus);
  }

  /**
   * Open the closed list with every option shown, as focusing the input does.
   * @returns Whether the list was closed and is now opened.
   */
  function openOptionList(): boolean {
    if (isOptionListOpen) return false;
    inputValue = '';
    isOptionListOpen = true;
    return true;
  }

  function handleFocusOut(
    event: FocusEvent & {
      currentTarget: EventTarget | null;
      relatedTarget: EventTarget | null;
    }
  ): void {
    // Do nothing if the focus is still be within the container
    if (
      event.currentTarget instanceof HTMLElement &&
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    )
      return;
    if (!isOptionListOpen) return;
    closeOptionList();
  }

  function changeFocusedOptionBy(steps: number): void {
    focusIndex = Math.min(Math.max(focusIndex + steps, 0), filteredOptions.length - 1);
    // When moving back to the first option, ensure that the input is also visible
    const element = focusIndex > 0 ? document.getElementById(`option-${focusIndex}-${id}`) : autocompleteInput;
    element?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
  }

  /**
   * What becomes of the focus when the list closes: the input is blurred (`'blur'`), keeps focus with its text selected so that typing replaces it (`'select'`), or is left alone while the browser moves focus on (`'none'`).
   */
  type ListCloseFocus = 'blur' | 'select' | 'none';

  /**
   * Close the list and show the chosen option in the input.
   * @param focus - What becomes of the focus. Default: `'blur'`
   */
  async function closeOptionList(focus: ListCloseFocus = 'blur'): Promise<void> {
    if (selected && !inputValue.startsWith(selectedPrefix))
      inputValue = `${selectedPrefix}${canonicalOptions.find((o) => o.id === selected)?.label}`;
    else if (!selected) inputValue = '';
    isOptionListOpen = false;
    if (focus === 'blur') autocompleteInput?.blur();
    if (focus !== 'select') return;
    await tick();
    autocompleteInput?.select();
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  let inputClass = $derived(
    `w-full max-w-md place-self-center vaa-control-edge ${onShadedBg ? 'bg-base-100' : 'bg-base-300'}`
  );
</script>

{#if name}
  <!-- bind: keep — hidden DOM input bind:value={selected}; selected is $bindable('') -->
  <input type="hidden" {name} bind:value={selected} />
{/if}

{#if isSingleShownAsText}
  <div
    aria-label={ariaLabel}
    {...concatClass(
      restProps,
      'flex items-center h-[3rem] rounded-lg px-[1rem] w-full max-w-md place-self-center text-secondary'
    )}>
    {selectedPrefix}
    {canonicalOptions[0].label}
  </div>
{:else if autocomplete === 'on'}
  <div class="w-full max-w-md place-self-center" onfocusout={handleFocusOut}>
    <!-- bind: keep — autocompleteInput is $state single ref; bind:value={inputValue} is two-way DOM input ($state). -->
    <input
      {...concatClass(restProps, `select ${inputClass}`)}
      class:text-secondary={selected === ''}
      placeholder={effectivePlaceholder}
      {disabled}
      bind:this={autocompleteInput}
      bind:value={inputValue}
      onfocus={handleFocus}
      onclick={openOptionList}
      onkeydown={handleKeydown}
      role="combobox"
      aria-label={ariaLabel}
      aria-autocomplete="list"
      aria-controls="menu-{id}"
      aria-expanded={isOptionListOpen}
      aria-activedescendant={focusIndex >= 0 ? `option-${focusIndex}-${id}` : ''} />
    {#if isOptionListOpen}
      <div class="relative">
        <ul
          id="menu-{id}"
          role="listbox"
          class="menu mb-xl absolute top-6 left-0 z-10 w-full max-w-md place-self-center rounded-lg border-none {onShadedBg
            ? 'bg-base-100'
            : 'bg-base-300'}">
          {#each filteredOptions as option, optionIndex}
            <!-- Keyboard interaction lives on the parent <input> via
                 onkeydown={handleKeydown} (Enter selects the option at focusIndex; aria-activedescendant points the screen reader at the matching <li>). The click handler here
                 is just the pointer-only path. -->
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- tabindex is necessary for the parents onfocusout to be able to detect focus held by the li element, and -1 keeps the options out of the tab order -->
            <li
              id="option-{optionIndex}-{id}"
              class="cursor-pointer rounded-lg"
              role="option"
              tabindex="-1"
              aria-selected={option.id === selected}
              onclick={() => handleSelect(option)}>
              <span
                class={optionIndex === focusIndex
                  ? 'bg-neutral/10 !outline-neutral !outline !outline-2 !outline-offset-0'
                  : ''}>
                {option.label}
              </span>
            </li>
          {:else}
            <li class="text-secondary pointer-events-none rounded-lg">
              <span>{t('components.select.noMatchingOptions')}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
{:else}
  <!-- bind: keep — two-way DOM select bind:value={selected}; selected is $bindable(''). -->
  <select
    aria-label={ariaLabel}
    {...concatClass(restProps, `select ${inputClass}`)}
    class:text-secondary={selected === ''}
    {disabled}
    bind:this={nativeSelect}
    bind:value={selected}
    onclick={handleClick}
    onchange={handleChange}>
    <option disabled selected value="">
      {effectivePlaceholder}
    </option>
    {#each canonicalOptions as { id, label }}
      <option value={id}>
        {#if selected === id}{selectedPrefix}{/if}
        {label}
      </option>
    {/each}
  </select>
{/if}
