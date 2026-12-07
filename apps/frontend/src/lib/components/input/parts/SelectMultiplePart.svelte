<!--
@component The options dropdown and selected-chips region `Input` renders for its `select-multiple` kind. The dropdown offers only the not-yet-selected options; each selected one gets a row with a delete button and, while `ordered` with two or more chosen, a Move up and a Move down button.

The dropdown names the current selection, `describedBy` and its keyboard hint in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `SelectMultiplePart.type.ts`.

### Callbacks
- `onChange`: triggered when an option chosen in the dropdown is to be added, with the dropdown as `currentTarget`.
- `onDeleteOption`: triggered when a selected option's delete button is pressed.
- `onMoveOption`: triggered when a chosen option's Move up or Move down button is pressed.

### Accessibility
- The dropdown stays a native `select`, whose first option is an enabled prompt with an empty value that adds nothing, and which the dropdown shows whenever no option waits to be added. A disabled prompt shown as the chosen option would open the platform's menu on a dimmed item.
- The dropdown is described by the current selection, numbered when `ordered` ("Selected: 1. Finnish, 2. English", or "None selected"), so that a screen reader reads it whenever focus enters the dropdown.
- An option chosen with the pointer, or in the platform's menu, is added at once, also when a key opened that menu. A browser that changes a closed dropdown's option with the arrow keys or by typing, as some browsers do, only shows the option, so that a screen reader reads each one: Enter in the dropdown, or the Add button shown beside it, adds the option shown. The dropdown's description says so.
- The chosen rows are rendered by their position, so a move or a deletion changes the rows' text rather than moving a row, and focus never falls to the page.
- Each chosen option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled.
- After a deletion, focus goes to the delete button of the previous chosen option, else to that of the next, else to the dropdown.
- An assertive live region, rendered from the start, announces the result of each action: an added or a removed option with the selection that results ("English added. Selected: 1. Finnish, 2. English"), and a moved option's new position of the count. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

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
    onChange,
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
  // Adding an option
  ////////////////////////////////////////////////////////////////////

  /** The keys with which a browser may change a closed dropdown's option without opening its menu. A printable character is one too. */
  const BROWSE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

  /**
   * The longest time, in milliseconds, from a browsing key to the `change` it fires. A browser that changes a closed dropdown's option on a key fires `change` while the key is handled; a browser that opens its menu on the key, as Safari on macOS does, may fire the `change` of the choice made in that menu still within the key's task, but only after the user has chosen.
   */
  const BROWSE_CHANGE_MS = 100;

  /** When a key that may change the dropdown's option was pressed in the task now running, or `undefined`. */
  let browseKeyAt: number | undefined;
  /** The option the dropdown shows after the user browsed to it with the keyboard, which waits for Enter or the Add button. */
  let shownOption: AnyChoice | undefined = $state();

  const keyboardHintId = $derived(`${id}-keyboard-hint`);
  const selectionId = $derived(`${id}-selection`);

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      if (dropdown && dropdown.selectedIndex > 0) {
        event.preventDefault();
        void addShownOption();
      }
      return;
    }
    const printable = event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey && !event.altKey;
    if (!BROWSE_KEYS.has(event.key) && !printable) return;
    const at = performance.now();
    browseKeyAt = at;
    setTimeout(() => {
      if (browseKeyAt === at) browseKeyAt = undefined;
    });
  }

  function handleChange(): void {
    const browsing = browseKeyAt != null && performance.now() - browseKeyAt < BROWSE_CHANGE_MS;
    browseKeyAt = undefined;
    if (browsing) {
      shownOption = unselectedOptions.find((option) => String(option.id) === dropdown?.value);
      return;
    }
    void addShownOption();
  }

  /**
   * Add the option the dropdown shows, if it shows one, and announce it with the selection that results.
   */
  async function addShownOption(): Promise<void> {
    shownOption = undefined;
    if (!dropdown || dropdown.selectedIndex <= 0) return;
    const value = dropdown.value;
    const option = unselectedOptions.find((o) => String(o.id) === value);
    onChange?.({ currentTarget: dropdown });
    if (!option) return;
    await tick();
    announcer.announce(t('components.input.optionAdded', { option: option.label, selection: selectionText }));
  }

  /**
   * Add the shown option from its Add button, focusing the dropdown first, as the button goes with the option.
   */
  function handleAddPress(): void {
    focus();
    void addShownOption();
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
   * Delete a chosen option and announce it with the selection that results. Focus goes to the delete button of the previous chosen option, else to that of the next, else to the dropdown. The previous row and the dropdown remain after the deletion, so focus moves there first; the next option takes the deleted one's row, whose button keeps focus.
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
  <div class="{inputContainerClass} join-item">
    <label class={inputLabelClass} for={id}>{label}</label>
    <div class={inputAndIconContainerClass}>
      {#if options?.length}
        <select
          {id}
          aria-describedby={[selectionId, describedBy, keyboardHintId].filter(Boolean).join(' ')}
          aria-invalid={invalid ? 'true' : undefined}
          aria-required={required ? 'true' : undefined}
          {disabled}
          {...concatClass(restProps ?? {}, selectClass)}
          bind:this={dropdown}
          onkeydown={handleKeydown}
          onchange={handleChange}>
          <option value="" selected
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
        <span id={selectionId} class="sr-only">{selectionText}</span>
        <span id={keyboardHintId} class="sr-only">{t('components.input.selectMultipleHint')}</span>
        {#if shownOption && !disabled}
          <Button
            variant="icon"
            icon="addToList"
            text="{t('components.input.addOption', { option: shownOption.label })}, {label}"
            data-testid="input-option-add"
            onclick={handleAddPress} />
        {/if}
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
