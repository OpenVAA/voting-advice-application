<!--
@component The options combobox and selected-chips region `Input` renders for its `select-multiple` kind. The combobox (`Select` with autocomplete) offers only the not-yet-selected options; each selected one gets a row with a delete button and, while `ordered` with two or more chosen, a Move up and a Move down button.

The combobox is named by the input's label, names the current selection and `describedBy` in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `SelectMultiplePart.type.ts`.

### Callbacks
- `onAddOption`: triggered when an option is chosen in the combobox, with its id.
- `onDeleteOption`: triggered when a selected option's delete button is pressed.
- `onMoveOption`: triggered when a chosen option's Move up or Move down button is pressed.

### Accessibility
- The combobox behaves as `Select`'s: its list opens on focus, a click or an arrow key; the arrow keys move the highlighted option, which is the combobox's `aria-activedescendant`, and nothing is added until Enter, Tab or a click chooses an option. Typing filters the options.
- After a choice the combobox is emptied for the next one, and its placeholder says whether to select the first, another or that all are selected. Focus stays on it after Enter.
- The combobox is described by the current selection, numbered when `ordered` ("Selected: 1. Finnish, 2. English", or "None selected"), so that a screen reader reads it whenever focus enters the combobox.
- The chosen rows are rendered by their position, so a move or a deletion changes the rows' text rather than moving a row, and focus never falls to the page.
- Each chosen option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled.
- After a deletion, focus goes to the delete button of the previous chosen option, else to that of the next, else to the combobox.
- An assertive live region, rendered from the start, announces the result of each action: an added or a removed option with the selection that results ("English added. Selected: 1. Finnish, 2. English"), and a moved option's new position of the count. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

### Bindable functions
- `focus`: Moves focus to the combobox, which opens its list.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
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
    onShadedBg,
    onAddOption,
    onDeleteOption,
    onMoveOption
  }: SelectMultiplePartProps = $props();

  const { t } = getComponentContext();

  const announcer = createLiveAnnouncer();

  /** The current selection, numbered when `ordered`: "Selected: 1. Finnish, 2. English", or "None selected". */
  const selectionText = $derived(
    selectedOptions.length
      ? t('components.input.selectedOptions', {
          options: selectedOptions
            .map((option, index) => (ordered ? `${index + 1}. ${option.label}` : option.label))
            .join(', ')
        })
      : t('components.input.noneSelected')
  );

  /** The name of a chosen option's position, e.g. "item 2 of 3". */
  function positionOf(index: number): string {
    return t('components.input.itemPosition', {
      position: String(index + 1),
      count: String(selectedOptions.length)
    });
  }

  ////////////////////////////////////////////////////////////////////
  // Adding an option
  ////////////////////////////////////////////////////////////////////

  /** The combobox. Absent when there are no options to offer. */
  let combobox: Select | undefined = $state();

  /** The option chosen in the combobox, held only until it is added, after which the combobox is emptied for the next choice. */
  let picked = $state('');

  const selectionId = $derived(`${id}-selection`);

  /**
   * Move focus to the combobox, which opens its list. Does nothing when it is not rendered.
   */
  export function focus(): void {
    combobox?.focus();
  }

  /**
   * Add the option chosen in the combobox, empty the combobox and announce the addition with the selection that results.
   */
  async function handlePick(optionId: string | undefined): Promise<void> {
    picked = '';
    const option = unselectedOptions.find((o) => String(o.id) === optionId);
    if (!option) return;
    onAddOption?.(option.id);
    await tick();
    announcer.announce(t('components.input.optionAdded', { option: option.label, selection: selectionText }));
  }

  ////////////////////////////////////////////////////////////////////
  // Moving and deleting chosen options
  ////////////////////////////////////////////////////////////////////

  /** The part's root, inside which the chosen rows' buttons are found. */
  let root: HTMLElement | undefined = $state();

  const canMove = $derived(!!ordered && !locked && !disabled && selectedOptions.length > 1);

  /**
   * Move a chosen option, move focus to its button of the same direction, or to its other button when that one is now disabled, and announce its new position.
   */
  async function handleMove(option: AnyChoice, index: number, direction: 'up' | 'down'): Promise<void> {
    const count = selectedOptions.length;
    const position = direction === 'up' ? index : index + 2;
    onMoveOption?.(option.id, direction);
    await tick();
    const pressed = moveButtonOf(option, direction);
    (pressed && !pressed.disabled ? pressed : moveButtonOf(option, direction === 'up' ? 'down' : 'up'))?.focus();
    announcer.announce(
      t('components.input.optionMoved', {
        option: option.label,
        position: String(position),
        count: String(count)
      })
    );
  }

  /**
   * Delete a chosen option and announce it with the selection that results. Focus goes to the delete button of the previous chosen option, else to that of the next, else to the combobox. The previous row and the combobox remain after the deletion, so focus moves there first; the next option takes the deleted one's row, whose button keeps focus.
   */
  async function handleDelete(option: AnyChoice, index: number): Promise<void> {
    const count = selectedOptions.length;
    if (count === 1) focus();
    else if (index > 0) deleteButtonAt(index - 1)?.focus();
    onDeleteOption?.(option.id);
    await tick();
    if (count > 1 && index === 0) deleteButtonAt(0)?.focus();
    announcer.announce(t('components.input.optionRemoved', { option: option.label, selection: selectionText }));
  }

  /** The Move up or Move down button of a chosen option, as rendered now. */
  function moveButtonOf(option: AnyChoice, direction: 'up' | 'down'): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(
      `[data-testid="input-option-move-${direction}"][data-option-id="${CSS.escape(String(option.id))}"]`
    );
  }

  /** The delete button of the chosen row at `index`. */
  function deleteButtonAt(index: number): HTMLButtonElement | undefined {
    return root?.querySelectorAll<HTMLButtonElement>('[data-testid="input-option-delete"]')[index];
  }
</script>

<div class="join join-vertical items-stretch {joinGap}" bind:this={root}>
  <!-- The row lets the combobox's list of options extend beyond it -->
  <div class={cn(inputContainerClass, 'join-item overflow-visible')}>
    <label id="{id}-label" class={inputLabelClass} for={id}>{label}</label>
    <div class={inputAndIconContainerClass}>
      {#if options?.length}
        <!-- bind: keep — `picked` is emptied after each choice, which empties the combobox for the next one -->
        <Select
          bind:this={combobox}
          bind:selected={picked}
          {id}
          aria-labelledby="{id}-label"
          aria-describedby={[selectionId, describedBy].filter(Boolean).join(' ')}
          aria-invalid={invalid ? 'true' : undefined}
          aria-required={required ? 'true' : undefined}
          {...concatClass(restProps ?? {}, selectClass)}
          label={placeholder ||
            (selectedOptions.length > 0
              ? selectedOptions.length === options.length
                ? t('components.input.allSelected')
                : t('components.input.selectAnother')
              : t('components.input.selectFirst'))}
          options={unselectedOptions.map((option) => ({ id: String(option.id), label: option.label }))}
          autocomplete="on"
          autoSelectSingle={false}
          {disabled}
          {onShadedBg}
          onChange={handlePick} />
        <span id={selectionId} class="sr-only">{selectionText}</span>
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

  <!-- Selected options, rendered by position so that a move or a deletion moves no focused button -->
  {#each selectedOptions as option, index}
    {@const buttonLabel = t('components.input.deleteOption', { option: option.label })}
    <div class="{inputContainerClass} join-item !justify-end">
      <span class={inputLabelClass} data-testid="input-option-chosen">{option.label}</span>
      <div class="{inputAndIconContainerClass} grow-0">
        {#if canMove}
          <Button
            variant="icon"
            icon="collapse"
            text="{t('components.input.moveOptionUp', { option: option.label })}, {positionOf(index)}, {label}"
            disabled={index === 0}
            data-testid="input-option-move-up"
            data-option-id={option.id}
            onclick={() => handleMove(option, index, 'up')} />
          <Button
            variant="icon"
            icon="expand"
            text="{t('components.input.moveOptionDown', { option: option.label })}, {positionOf(index)}, {label}"
            disabled={index === selectedOptions.length - 1}
            data-testid="input-option-move-down"
            data-option-id={option.id}
            onclick={() => handleMove(option, index, 'down')} />
        {/if}
        {#if !locked}
          <button
            type="button"
            title={buttonLabel}
            data-testid="input-option-delete"
            data-option-id={option.id}
            onclick={() => handleDelete(option, index)}>
            <span class="sr-only">{buttonLabel}, {positionOf(index)}, {label}</span>
            <Icon name="close" class={iconBadgeClass} />
          </button>
        {/if}
      </div>
    </div>
  {/each}

  <!-- The announcement of the last addition, deletion or move -->
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="input-option-move-status">
    {announcer.message}
  </div>
</div>
