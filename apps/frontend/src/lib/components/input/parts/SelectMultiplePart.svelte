<!--
@component The options combobox and selected-chips region `Input` renders for its `select-multiple` kind. The combobox (`Select` with autocomplete) offers only the not-yet-selected options; each selected one gets a row with a Remove button and, while `ordered` with two or more selected, a Move up and a Move down button.

The combobox is named by the input's label, which `Input` shows above the field together with the required and locked badges, names the current selection and `describedBy` in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `SelectMultiplePart.type.ts`.

### Callbacks
- `onAddOption`: triggered when an option is selected in the combobox, with its id.
- `onRemoveOption`: triggered when a selected option's Remove button is pressed.
- `onMoveOption`: triggered when a selected option's Move up or Move down button is pressed.

### Accessibility
- The combobox behaves as `Select`'s: its list opens on focus, a click or an arrow key; the arrow keys move the highlighted option, which is the combobox's `aria-activedescendant`, and nothing is added until Enter, Tab or a click selects an option. Typing filters the options.
- After a selection the combobox is emptied for the next one, and its placeholder says whether to select the first, another or that all are selected, and is empty while no more can be selected. Focus stays on it after Enter.
- The combobox is described by the current selection, numbered when `ordered` ("Selected: 1. Finnish, 2. English", or "None selected"), so that a screen reader reads it whenever focus enters the combobox.
- While `limitText` is set, it is shown below the selected rows and describes the combobox. It is not a live region: the announcement below repeats it for each option refused.
- The selected rows are rendered by their position, so a move or a removal changes the rows' text rather than moving a row, and focus never falls to the page.
- Each selected option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled.
- After a removal, focus goes to the Remove button of the previous selected option, else to that of the next, else to the combobox.
- An assertive live region, rendered from the start, announces the result of each action: an added or a removed option with the selection that results ("English added. Selected: 1. Finnish, 2. English"), a moved option's new position of the count, or `limitText` for an option refused. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

### Bindable functions
- `focus`: Moves focus to the combobox, which opens its list.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { focusMoveButton, itemPosition } from './reorder';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
  import { inputAndIconContainerClass, inputContainerClass, inputLabelClass, joinGap, selectClass } from '../shared';
  import type { AnyChoice } from '@openvaa/data';
  import type { MoveDirection } from './reorder';
  import type { SelectMultiplePartProps } from './SelectMultiplePart.type';

  let {
    id,
    label,
    placeholder,
    disabled,
    locked,
    required,
    describedBy,
    invalid,
    options,
    selectedOptions,
    unselectedOptions,
    limitText,
    ordered,
    restProps,
    onShadedBg,
    onAddOption,
    onRemoveOption,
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

  /** The name of a selected option's position, e.g. "item 2 of 3". */
  function positionOf(index: number): string {
    return itemPosition(t, index, selectedOptions.length);
  }

  ////////////////////////////////////////////////////////////////////
  // Adding an option
  ////////////////////////////////////////////////////////////////////

  /** The combobox. Absent when there are no options to offer. */
  let combobox: Select | undefined = $state();

  /** The option selected in the combobox, held only until it is added, after which the combobox is emptied for the next selection. */
  let selectedId = $state('');

  const selectionId = $derived(`${id}-selection`);
  const limitId = $derived(`${id}-limit`);

  /**
   * Move focus to the combobox, which opens its list. Does nothing when it is not rendered.
   */
  export function focus(): void {
    combobox?.focus();
  }

  /**
   * Add the option selected in the combobox, empty the combobox and announce the addition with the selection that results, or the limit when the option was refused for it.
   */
  async function handleSelect(optionId: string | undefined): Promise<void> {
    selectedId = '';
    const option = unselectedOptions.find((o) => String(o.id) === optionId);
    if (!option) return;
    onAddOption?.(option.id);
    await tick();
    if (!selectedOptions.some((o) => o.id === option.id)) {
      if (limitText) announcer.announce(limitText);
      return;
    }
    announcer.announce(t('components.input.optionAdded', { option: option.label, selection: selectionText }));
  }

  ////////////////////////////////////////////////////////////////////
  // Moving and removing selected options
  ////////////////////////////////////////////////////////////////////

  /** The part's root, inside which the selected rows' buttons are found. */
  let root: HTMLElement | undefined = $state();

  const canMove = $derived(!!ordered && !locked && !disabled && selectedOptions.length > 1);

  /**
   * Move a selected option, move focus to its button of the same direction, or to its other button when that one is now disabled, and announce its new position.
   */
  async function handleMove(option: AnyChoice, index: number, direction: 'up' | 'down'): Promise<void> {
    const count = selectedOptions.length;
    const position = direction === 'up' ? index : index + 2;
    onMoveOption?.(option.id, direction);
    await tick();
    focusMoveButton((d) => moveButtonOf(option, d), direction);
    announcer.announce(
      t('components.input.optionMoved', {
        option: option.label,
        position: String(position),
        count: String(count)
      })
    );
  }

  /**
   * Remove a selected option and announce it with the selection that results. Focus goes to the Remove button of the previous selected option, else to that of the next, else to the combobox. The previous row and the combobox remain after the removal, so focus moves there first; the next option takes the removed one's row, whose button keeps focus.
   */
  async function handleRemove(option: AnyChoice, index: number): Promise<void> {
    const count = selectedOptions.length;
    if (count === 1) focus();
    else if (index > 0) removeButtonAt(index - 1)?.focus();
    onRemoveOption?.(option.id);
    await tick();
    if (count > 1 && index === 0) removeButtonAt(0)?.focus();
    announcer.announce(t('components.input.optionRemoved', { option: option.label, selection: selectionText }));
  }

  /** The Move up or Move down button of a selected option, as rendered now. */
  function moveButtonOf(option: AnyChoice, direction: MoveDirection): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(
      `[data-option-action="move-${direction}"][data-option-id="${CSS.escape(String(option.id))}"]`
    );
  }

  /** The Remove button of the selected row at `index`. */
  function removeButtonAt(index: number): HTMLButtonElement | undefined {
    return root?.querySelectorAll<HTMLButtonElement>('[data-option-action="remove"]')[index];
  }
</script>

<div class="join join-vertical items-stretch {joinGap}" bind:this={root}>
  <!-- The row lets the combobox's list of options extend beyond it -->
  <div class={cn(inputContainerClass, 'join-item overflow-visible')}>
    <!-- With no label beside it, the combobox fills the row, past the maximum width `Select` gives itself -->
    <div class="{inputAndIconContainerClass} *:max-w-none">
      {#if options?.length}
        <!-- bind: keep — `selectedId` is emptied after each selection, which empties the combobox for the next one -->
        <Select
          bind:this={combobox}
          bind:selected={selectedId}
          {id}
          aria-labelledby="{id}-label"
          aria-describedby={idRefs(selectionId, describedBy, limitText ? limitId : undefined)}
          aria-invalid={invalid ? 'true' : undefined}
          aria-required={required ? 'true' : undefined}
          {...concatClass(restProps ?? {}, `${selectClass} max-w-none ps-md`)}
          placeholder={placeholder ||
            (selectedOptions.length > 0
              ? selectedOptions.length === options.length
                ? t('components.input.allSelected')
                : limitText
                  ? ''
                  : t('components.input.selectAnother')
              : t('components.input.selectFirst'))}
          options={unselectedOptions.map((option) => ({ id: String(option.id), label: option.label }))}
          autocomplete="on"
          autoSelectSingle={false}
          {disabled}
          {onShadedBg}
          onChange={handleSelect} />
        <span id={selectionId} class="sr-only">{selectionText}</span>
      {:else}
        <ErrorMessage inline message={t('error.general')} />
      {/if}
    </div>
  </div>

  <!-- Selected options, rendered by position so that a move or a removal moves no focused button -->
  {#each selectedOptions as option, index}
    {@const name = { option: option.label, position: positionOf(index), field: label }}
    <div class="{inputContainerClass} join-item">
      <span class={inputLabelClass} data-testid="input-option-selected">{option.label}</span>
      <div class="{inputAndIconContainerClass} grow-0">
        {#if canMove}
          <Button
            type="button"
            variant="icon"
            icon="moveUp"
            text={t('components.input.moveOptionUp', name)}
            disabled={index === 0}
            data-testid="input-option-move-up"
            data-option-action="move-up"
            data-option-id={option.id}
            onclick={() => handleMove(option, index, 'up')} />
          <Button
            type="button"
            variant="icon"
            icon="moveDown"
            text={t('components.input.moveOptionDown', name)}
            disabled={index === selectedOptions.length - 1}
            data-testid="input-option-move-down"
            data-option-action="move-down"
            data-option-id={option.id}
            onclick={() => handleMove(option, index, 'down')} />
        {/if}
        {#if !locked}
          <Button
            type="button"
            variant="icon"
            icon="close"
            text={t('components.input.removeOptionInField', name)}
            title={t('components.input.deleteOption', { option: option.label })}
            data-testid="input-option-remove"
            data-option-action="remove"
            data-option-id={option.id}
            onclick={() => handleRemove(option, index)} />
        {/if}
      </div>
    </div>
  {/each}

  {#if limitText}
    <p id={limitId} class="small-label text-secondary">{limitText}</p>
  {/if}

  <!-- The announcement of the last addition, refusal, removal or move -->
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="input-option-status">
    {announcer.message}
  </div>
</div>
