<!--
@component The options dropdown and selected-chips region `Input` renders for its `select-multiple` kind. The dropdown offers only the not-yet-selected options; each selected one gets a row with a delete button and, while `ordered` with two or more chosen, a Move up and a Move down button.

The dropdown names `describedBy` in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `SelectMultiplePart.type.ts`.

### Callbacks
- `onChange`: triggered when an option is selected in the dropdown.
- `onDeleteOption`: triggered when a selected option's delete button is pressed.
- `onMoveOption`: triggered when a chosen option's Move up or Move down button is pressed.

### Accessibility
- Each move button is named after its option and the input's label, as the delete button is, and is disabled at its end of the list.
- After a move, focus stays on the moved option's button of the same direction, or on its other button when that one is now disabled.
- A polite live region announces the option's new position of the count.

### Bindable functions
- `focus`: Moves focus to the dropdown.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import {
    iconBadgeClass,
    inputAndIconContainerClass,
    inputContainerClass,
    inputLabelClass,
    joinGap,
    selectClass
  } from '../shared';
  import type { AnyChoice } from '@openvaa/data';
  import type { SelectMultiplePartProps } from './SelectMultiplePart.type';

  let {
    id,
    label,
    placeholder,
    disabled,
    locked,
    showRequired,
    required,
    describedBy,
    invalid,
    options,
    selectedOptions,
    unselectedOptions,
    ordered,
    restProps,
    onChange,
    onDeleteOption,
    onMoveOption
  }: SelectMultiplePartProps = $props();

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Keyboard navigation
  ////////////////////////////////////////////////////////////////////

  /** The dropdown. Absent when there are no options to offer. */
  let dropdown: HTMLSelectElement | undefined = $state();

  /**
   * Move focus to the dropdown. Does nothing when it is not rendered.
   */
  export function focus(): void {
    dropdown?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // Moving chosen options
  ////////////////////////////////////////////////////////////////////

  /** The part's root, inside which a moved option's buttons are found again. */
  let root: HTMLElement | undefined = $state();
  /** What the live region last announced. */
  let announcement = $state('');

  const canMove = $derived(!!ordered && !locked && !disabled && selectedOptions.length > 1);

  /**
   * Move a chosen option, announce its new position and keep focus on its button of the same direction, or on its other button when that one is now disabled.
   */
  async function handleMove(option: AnyChoice, index: number, direction: 'up' | 'down'): Promise<void> {
    const count = selectedOptions.length;
    const position = direction === 'up' ? index : index + 2;
    onMoveOption?.(option.id, direction);
    announcement = t('components.input.optionMoved', {
      option: option.label,
      position: String(position),
      count: String(count)
    });
    await tick();
    const pressed = moveButtonOf(option, direction);
    (pressed && !pressed.disabled ? pressed : moveButtonOf(option, direction === 'up' ? 'down' : 'up'))?.focus();
  }

  /** The Move up or Move down button of a chosen option, as rendered now. */
  function moveButtonOf(option: AnyChoice, direction: 'up' | 'down'): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(
      `[data-testid="input-option-move-${direction}"][data-option-id="${CSS.escape(String(option.id))}"]`
    );
  }
</script>

<div class="join join-vertical items-stretch {joinGap}" bind:this={root}>
  <div class="{inputContainerClass} join-item">
    <label class={inputLabelClass} for={id}>{label}</label>
    <div class={inputAndIconContainerClass}>
      {#if options?.length}
        <select
          {id}
          aria-describedby={describedBy}
          aria-invalid={invalid ? 'true' : undefined}
          aria-required={required ? 'true' : undefined}
          {disabled}
          {...concatClass(restProps ?? {}, selectClass)}
          bind:this={dropdown}
          onchange={(e) => onChange?.(e)}>
          <option disabled selected
            >{placeholder ||
              (selectedOptions.length > 0
                ? selectedOptions.length === options.length
                  ? t('components.input.allSelected')
                  : t('components.input.selectAnother')
                : t('components.input.selectFirst'))}</option>
          {#each unselectedOptions as option}
            <option value={option.id}>{option.label}</option>
          {/each}
        </select>
      {:else}
        <ErrorMessage inline message={t('error.general')} />
      {/if}
      {#if showRequired}
        <div class="text-warning">
          <Icon name="required" class={iconBadgeClass} /><span class="sr-only">{t('common.required')}</span>
        </div>
      {/if}
      {#if locked}
        <div class="text-secondary">
          <Icon name="locked" class={iconBadgeClass} /><span class="sr-only">{t('common.locked')}</span>
        </div>
      {/if}
    </div>
  </div>

  <!-- Selected options -->
  {#each selectedOptions as option, index (option.id)}
    {@const buttonLabel = t('components.input.deleteOption', { option: option.label })}
    <div class="{inputContainerClass} join-item !justify-end">
      <span class={inputLabelClass} data-testid="input-option-chosen">{option.label}</span>
      <div class="{inputAndIconContainerClass} grow-0">
        {#if canMove}
          <Button
            variant="icon"
            icon="collapse"
            text="{t('components.input.moveOptionUp', { option: option.label })}, {label}"
            disabled={index === 0}
            data-testid="input-option-move-up"
            data-option-id={option.id}
            onclick={() => handleMove(option, index, 'up')} />
          <Button
            variant="icon"
            icon="expand"
            text="{t('components.input.moveOptionDown', { option: option.label })}, {label}"
            disabled={index === selectedOptions.length - 1}
            data-testid="input-option-move-down"
            data-option-id={option.id}
            onclick={() => handleMove(option, index, 'down')} />
        {/if}
        {#if !locked}
          <button type="button" title={buttonLabel} onclick={() => onDeleteOption?.(option.id)}>
            <span class="sr-only">{buttonLabel}, {label}</span>
            <Icon name="close" class={iconBadgeClass} />
          </button>
        {/if}
      </div>
    </div>
  {/each}

  <!-- The announcement of the last move -->
  <div aria-live="polite" class="sr-only" data-testid="input-option-move-status">{announcement}</div>
</div>
