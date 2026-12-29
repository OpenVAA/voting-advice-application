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
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { focusMoveButton, itemPosition } from './reorder';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
  import { bed } from '../../bed.svelte';
  import { cornerClass, guidanceClass, numberedClass, overlapClass, rowClass, selectClass } from '../shared';
  import { RankNumber } from '#lib/components/ranking/index.ts';
  import RowButtons from './RowButtons.svelte';
  import RowGrip from './RowGrip.svelte';
  import { createPointerDrag } from '#lib/utils/pointerSortable.svelte.ts';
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
    onMoveOption,
    onMoveOptionTo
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
    if (!showCombobox && !listed) removeButtonAt(selectedOptions.findIndex((o) => o.id === option.id))?.focus();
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
    focusMoveButton((d) => moveButtonAt(position - 1, d), direction);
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
    if (count === 1) focus();
    announcer.announce(t('components.input.optionRemoved', { option: option.label, selection: selectionText }));
  }

  function moveButtonAt(index: number, direction: MoveDirection): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(`[data-row-part="move-${direction}"][data-row-index="${index}"]`);
  }

  function removeButtonAt(index: number): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(`[data-row-part="remove"][data-row-index="${index}"]`);
  }

  ////////////////////////////////////////////////////////////////////
  // Dragging, and the list of the remaining options
  ////////////////////////////////////////////////////////////////////

  const drag = createPointerDrag({
    ids: () => selectedOptions.map((o) => String(o.id)),
    idOf: (handle) => handle.dataset.rowId,
    items: (zone) => [...zone.querySelectorAll<HTMLElement>('[data-row]')],
    sourceSelector: '[data-row]',
    ghostStripped: ['data-row', 'data-row-id', 'data-row-part', 'data-row-index'],
    onDrop: async (optionId, gap) => {
      const from = selectedOptions.findIndex((o) => String(o.id) === optionId);
      const option = selectedOptions[from];
      const to = gap > from ? gap - 1 : gap;
      onMoveOptionTo?.(option.id, to);
      await tick();
      focusMoveButton((d) => moveButtonAt(to, d), 'up');
      announcer.announce(t('components.input.optionMoved', { option: option.label, position: String(to + 1), count: String(selectedOptions.length) }));
    }
  });

  const listed = $derived(bed.knobs.add === 'list');
  const above = $derived(bed.knobs.add === 'above');
  /** The combobox is there while something can be added. A locked field with something chosen shows only that. */
  const allSelected = $derived(!!options?.length && !unselectedOptions.length);
  const showCombobox = $derived(!listed && !(disabled && selectedOptions.length) && !allSelected && !limitText);
  /** The combobox's number: the place the next option takes. */
  const nextRank = $derived(above && selectedOptions.length ? undefined : selectedOptions.length + 1);
  const cells = $derived(selectedOptions.length + (showCombobox ? 1 : 0));
  const firstRow = $derived(showCombobox && above ? 1 : 0);

  async function handleListAdd(option: AnyChoice, index: number): Promise<void> {
    await handleSelect(String(option.id));
    const rest = root?.querySelectorAll<HTMLElement>('[data-pool-item]') ?? [];
    (rest[Math.min(index, rest.length - 1)] ?? removeButtonAt(selectedOptions.length - 1))?.focus();
  }
</script>

{#snippet combobox_()}
  <!-- The list of options extends beyond the field -->
  <div class={cn(overlapClass(above ? 0 : cells - 1), numberedClass)}>
    {#if ordered}<RankNumber rank={nextRank} max={options.length} />{/if}
    <div class="min-w-0 grow *:max-w-none">
    {#if options?.length}
      <Select
        bind:this={combobox}
        bind:selected={selectedId}
        {id}
        aria-labelledby="{id}-label"
        aria-describedby={idRefs(selectionId, describedBy, limitText ? limitId : undefined)}
        aria-invalid={invalid ? 'true' : undefined}
        aria-required={required ? 'true' : undefined}
        {...concatClass(restProps ?? {}, cn(selectClass, cornerClass(above ? 0 : cells - 1, cells)))}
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
{/snippet}

<div class="flex flex-col" bind:this={root}>
  {#if showCombobox && above}{@render combobox_()}{/if}
  <!-- Selected options, rendered by position so that a move or a removal moves no focused button -->
  <div class="flex flex-col" {@attach canMove ? drag.zone : undefined}>
    {#each selectedOptions as option, index}
      {@const name = { option: option.label, position: positionOf(index), field: label }}
      <div class={cn(overlapClass(index + firstRow), numberedClass)}>
        {#if ordered}<RankNumber rank={index + 1} max={options.length} />{/if}
        <div class={cn(rowClass, cornerClass(index + firstRow, cells), 'min-w-0 grow')} data-row class:opacity-40={drag.draggingId === String(option.id)}>
        {#if canMove}
          <RowGrip {index} count={selectedOptions.length} rowId={String(option.id)} gap={drag.gap} handle={drag.handle} />
        {/if}
        <span class="{canMove ? 'px-sm' : 'px-md'} min-w-0 grow py-8 wrap-anywhere hyphens-auto" data-testid="input-option-selected">{option.label}</span>
        {#if !disabled}
          <RowButtons
            {index}
            count={selectedOptions.length}
            testId="input-option"
            names={{
              up: canMove ? t('components.input.moveOptionUp', name) : undefined,
              down: canMove ? t('components.input.moveOptionDown', name) : undefined,
              remove: t('components.input.removeOptionInField', name)
            }}
            onMove={(direction) => handleMove(option, index, direction)}
            onRemove={() => handleRemove(option, index)} />
        {/if}
        </div>
      </div>
    {/each}
  </div>
  {#if showCombobox && !above}{@render combobox_()}{/if}

  {#if listed && !disabled && !limitText && unselectedOptions.length}
    <ul role="list" class="m-0 flex list-none flex-col p-0 {selectedOptions.length ? 'mt-8' : ''}">
      {#each unselectedOptions as option, index (option.id)}
        <li class={cn(overlapClass(index), numberedClass)}>
          {#if ordered}<RankNumber max={options.length} />{/if}
          <button
            type="button"
            data-pool-item
            class={cn(rowClass, cornerClass(index, unselectedOptions.length), 'min-w-0 grow text-primary px-md cursor-pointer text-start focus-visible:outline-2 focus-visible:outline-offset-2')}
            onclick={() => handleListAdd(option, index)}><span class="grow py-8 wrap-anywhere">{option.label}</span></button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if limitText}
    <p id={limitId} class={guidanceClass}>{limitText}</p>
  {:else if allSelected && !locked}
    <p class={guidanceClass}>{t('components.input.allSelected')}</p>
  {/if}

  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="input-option-status">
    {announcer.message}
  </div>
</div>
