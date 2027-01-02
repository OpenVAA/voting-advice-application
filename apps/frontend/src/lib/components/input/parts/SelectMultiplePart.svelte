<!--
@component The options combobox and the selected rows `Input` renders for its `select-multiple` kind. The combobox (`Select` with autocomplete) offers only the not-yet-selected options; each selected one gets a row as in the ranking, with a Remove button and, while the selection is ordered, its number and, with two or more selected, a handle to drag it by and a Move up and a Move down button. The combobox stands below the rows, as their last one, while something can be added.

The combobox is named by the input's label, which `Input` shows above the field together with the required and locked badges, names the current selection and `describedBy` in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `SelectMultiplePart.type.ts`.

### Accessibility
- The combobox behaves as `Select`'s: its list opens on focus, a click or an arrow key; the arrow keys move the highlighted option, which is the combobox's `aria-activedescendant`, and nothing is added until Enter, Tab or a click selects an option. Typing filters the options.
- After a selection the combobox is emptied for the next one, and its placeholder says whether to select the first or another. Focus stays on it after Enter, and goes to the added option's Remove button when nothing more can be added.
- The combobox is described by the current selection, numbered when `ordered` ("Selected: 1. Finnish, 2. English", or "None selected"), so that a screen reader reads it whenever focus enters the combobox.
- Once every option is selected or `limitText` is set, a sentence saying so takes the combobox's place, and is announced after the option that brought it.
- The part is a group named by the input's label, which carries `describedBy` while there is no combobox. The selected rows are a list named by the label, an ordered one when `ordered`.
- The selected rows are rendered by their position, so a move or a removal changes the rows' text rather than moving a row, and focus never falls to the page.
- Each selected option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled; after a drop, to its Move up in the same way.
- After a removal, focus goes to the Remove button of the previous selected option, else to that of the next, else to the combobox.
- An assertive live region, rendered from the start, announces the result of each action: an added or a removed option with the selection that results ("English added. Selected: 1. Finnish, 2. English"), a moved option's new position of the count. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

### Bindable functions
- `focus`: Moves focus to the combobox, which opens its list, or to the last selected option's Remove button when nothing more can be added.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import {
    createPointerSortable,
    focusMoveButton,
    GUIDANCE_CLASS,
    RankNumber,
    rowButton,
    RowButtons,
    RowHandle
  } from '#lib/components/ranking/index.ts';
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { itemPosition } from './reorder';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
  import { cornerClass, numberedClass, overlapClass, rowClass, selectClass } from '../shared';
  import type { AnyChoice } from '@openvaa/data';
  import type { MoveDirection } from '#lib/components/ranking/index.ts';
  import type { SelectMultiplePartProps } from './SelectMultiplePart.type';

  let {
    id,
    label,
    placeholder,
    disabled,
    required,
    describedBy,
    invalid,
    options,
    selection,
    limitText,
    restProps,
    optionAction,
    onShadedBg
  }: SelectMultiplePartProps = $props();

  const { t } = getComponentContext();

  const announcer = createLiveAnnouncer();

  const count = $derived(selection.selected.length);
  const canMove = $derived(selection.ordered && !disabled && count > 1);
  /** What is said in the combobox's place once nothing more can be added. */
  const endText = $derived(
    disabled || !options?.length ? undefined : selection.complete ? t('components.input.allSelected') : limitText
  );
  /** The combobox is there while something can be added. A disabled input shows it only when nothing is selected. */
  const showCombobox = $derived(disabled ? !count : !endText);
  /** The number of joined fields. */
  const fieldCount = $derived(count + (showCombobox ? 1 : 0));

  /** The current selection, numbered when ordered: "Selected: 1. Finnish, 2. English", or "None selected". */
  const selectionText = $derived(
    count
      ? t('components.input.selectedOptions', {
          options: selection.selected
            .map((option, index) => (selection.ordered ? `${index + 1}. ${option.label}` : option.label))
            .join(', ')
        })
      : t('components.input.noneSelected')
  );

  /** The part's root, inside which the selected rows' buttons are found. */
  let root: HTMLElement | undefined = $state();

  ////////////////////////////////////////////////////////////////////
  // Adding an option
  ////////////////////////////////////////////////////////////////////

  let combobox: Select | undefined = $state();

  /** The option selected in the combobox, held only until it is added, after which the combobox is emptied for the next selection. */
  let selectedId = $state('');

  const selectionId = $derived(`${id}-selection`);

  /**
   * Move focus to the combobox, which opens its list, or to the last option's Remove button when nothing more can be added.
   */
  export function focus(): void {
    (combobox ?? rowButton(root, count - 1, 'remove'))?.focus();
  }

  /**
   * Add the option selected in the combobox, empty the combobox and announce the addition with the selection that results. When the combobox is gone, focus goes to the added option's Remove button.
   */
  async function handleSelect(optionId: string | undefined): Promise<void> {
    selectedId = '';
    const option = selection.pool.find((o) => String(o.id) === optionId);
    if (!option) return;
    const index = selection.add(option.id);
    if (index < 0) return;
    await tick();
    if (!showCombobox) rowButton(root, index, 'remove')?.focus();
    const added = t('components.input.optionAdded', { option: option.label, selection: selectionText });
    announcer.announce(endText ? `${added} ${endText}` : added);
  }

  ////////////////////////////////////////////////////////////////////
  // Moving and removing selected options
  ////////////////////////////////////////////////////////////////////

  /**
   * After an option has taken the position at `index`, move focus to its button of `direction`, or to its other button when that one is disabled, and announce its position.
   */
  async function handleMoved(option: AnyChoice, index: number, direction: MoveDirection): Promise<void> {
    await tick();
    focusMoveButton(root, index, direction);
    announcer.announce(
      t('components.input.optionMoved', {
        option: option.label,
        position: String(index + 1),
        count: String(count)
      })
    );
  }

  function handleMove(option: AnyChoice, direction: MoveDirection): void {
    const index = selection.moveBy(option.id, direction === 'up' ? -1 : 1);
    if (index >= 0) void handleMoved(option, index, direction);
  }

  // svelte-warning: accepted — `Input` gives the part one selection for its whole life.
  // svelte-ignore state_referenced_locally
  const sortable = createPointerSortable(selection, (_, rank) => {
    void handleMoved(selection.selected[rank - 1], rank - 1, 'up');
  });

  /**
   * Remove a selected option and announce it with the selection that results. Focus goes to the Remove button of the previous selected option, else to that of the next, else to the combobox: before the removal, so that it never falls to the page, and after it, when the target may only then be rendered.
   */
  async function handleRemove(option: AnyChoice, index: number): Promise<void> {
    const isLast = count === 1;
    function moveFocus(): void {
      if (isLast) focus();
      else rowButton(root, Math.max(index - 1, 0), 'remove')?.focus();
    }
    moveFocus();
    selection.remove(option.id);
    await tick();
    moveFocus();
    announcer.announce(t('components.input.optionRemoved', { option: option.label, selection: selectionText }));
  }
</script>

<div
  role="group"
  aria-labelledby="{id}-label"
  aria-describedby={showCombobox ? undefined : describedBy}
  class="flex flex-col"
  bind:this={root}>
  {#if count}
    <!-- Rendered by position, so that a move or a removal moves no focused button -->
    <svelte:element
      this={selection.ordered ? 'ol' : 'ul'}
      role="list"
      aria-labelledby="{id}-label"
      class="m-0 flex list-none flex-col p-0"
      {@attach canMove ? sortable.zone : undefined}>
      {#each selection.selected as option, index}
        {@const name = { option: option.label, position: itemPosition(t, index, count), field: label }}
        <li class={cn(overlapClass(index), numberedClass)}>
          {#if selection.ordered}<RankNumber rank={index + 1} max={options?.length ?? 0} />{/if}
          <div
            class={cn(rowClass, 'gap-x-sm', canMove ? 'ps-4' : 'ps-md', cornerClass(index, fieldCount))}
            class:opacity-40={sortable.draggingId === option.id}
            data-ranked-item
            data-drag-source>
            {#if canMove}
              <RowHandle {index} {count} itemId={option.id} gap={sortable.gap} handle={sortable.handle} joined />
            {/if}
            <span class="hyphens-label min-w-0 grow py-8 wrap-anywhere" data-testid="input-option-selected"
              >{option.label}</span>
            {@render optionAction?.(option)}
            {#if !disabled}
              <RowButtons
                {index}
                {count}
                testIdPrefix="input-option"
                names={{
                  up: canMove ? t('components.input.moveOptionUp', name) : undefined,
                  down: canMove ? t('components.input.moveOptionDown', name) : undefined,
                  remove: t('components.input.removeOptionInField', name)
                }}
                onMove={(direction) => handleMove(option, direction)}
                onRemove={() => handleRemove(option, index)} />
            {/if}
          </div>
        </li>
      {/each}
    </svelte:element>
  {/if}

  {#if !options?.length}
    <ErrorMessage inline message={t('error.general')} />
  {:else if showCombobox}
    <div class={cn(overlapClass(count), numberedClass)}>
      {#if selection.ordered}<RankNumber rank={count + 1} max={options.length} />{/if}
      <div class="min-w-0 grow *:max-w-none">
        <Select
          bind:this={combobox}
          bind:selected={selectedId}
          {id}
          aria-labelledby="{id}-label"
          aria-describedby={idRefs(selectionId, describedBy)}
          aria-invalid={invalid ? 'true' : undefined}
          aria-required={required ? 'true' : undefined}
          {...concatClass(restProps ?? {}, cn(selectClass, cornerClass(count, fieldCount)))}
          placeholder={placeholder || t(count ? 'components.input.selectAnother' : 'components.input.selectFirst')}
          options={selection.pool.map((option) => ({ id: String(option.id), label: option.label }))}
          autocomplete="on"
          autoSelectSingle={false}
          {disabled}
          {onShadedBg}
          onChange={handleSelect} />
        <span id={selectionId} class="sr-only">{selectionText}</span>
      </div>
    </div>
  {:else if endText}
    <p class="{GUIDANCE_CLASS} text-secondary" data-testid="input-option-end">{endText}</p>
  {/if}

  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="input-option-status">
    {announcer.message}
  </div>
</div>
