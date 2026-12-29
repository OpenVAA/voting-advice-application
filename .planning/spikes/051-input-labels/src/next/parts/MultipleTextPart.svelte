<!--
@component The row list `Input` renders for its multi-text kinds: one text input per value, with add / remove / reorder controls. Absorbed from the former standalone `MultipleTextInput` component, which had no multilingual mode; each row now behaves much the same as a normal multilingual text item.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Behaviour
- Empty rows are dropped on save (`onChange`); duplicates are preserved; array
  order equals on-screen row order.
- When `multilingual`, a row carries one text per locale and is dropped only when
  EVERY locale is empty, so a row written in a language the user is not currently viewing is never silently discarded. Emptiness is the same trim rule, applied per locale. Only the locales actually written are emitted.
- `minItems > 1` renders that many rows initially and disables per-row removal
  below the floor (`max(minItems ?? 1, 1)`). Reorder is allowed even at the floor.
- `maxItems` reached → the Add button is disabled.
- Values are opaque strings: no numeric coercion, no dedup, no sorting, no case
  folding, no Unicode normalization.

- When `multilingual`, each field and its language label carry `lang` set to their locale. Every field names `describedBy` in its `aria-describedby`, and is marked `aria-invalid` while `invalid`. The first row's field of the displayed locale also names `translationInfoId` when it is given.

### Accessibility
- Each field is named by the input's label and its row's position of the count ("item 2 of 3"), and in multilingual mode by its language too. Each row's Move up, Move down and Remove button is named by its action and the row's position.
- Rows are rendered by their position, so a move changes the rows' text rather than moving a row. After a move, focus goes to the moved row's button of the same direction, or to its other button when that one is now disabled.
- After a removal, focus goes to the previous row's first field, or to the new first row's when the first row was removed.
- An assertive live region, rendered from the start, announces the result of a move, the row by its text and its new position of the count ("“Oslo” moved to position 1 of 2"), and of a removal ("“Oslo” removed"); a row with no text is named by its position. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

### Properties
See `MultipleTextPart.type.ts`.

### Callbacks
- `onChange`: triggered on every edit / add / remove / reorder with the filtered,
  order-preserving value array.

### Bindable functions
- `focus`: Moves focus to the first row's first field.
-->

<script lang="ts">
  import { isLocalizedString } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { cn, idRefs } from '#lib/utils/components.ts';
  import { focusMoveButton, itemPosition, swapAdjacent } from './reorder';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
  import { bed } from '../../bed.svelte';
  import { cornerClass, fieldClass, insideLabelClass, numberedClass, overlapClass, rowClass, rowInputClass, tallInputClass } from '../shared';
  import { createPointerDrag } from '#lib/utils/pointerSortable.svelte.ts';
  import { RankNumber } from '#lib/components/ranking/index.ts';
  import RowButtons from './RowButtons.svelte';
  import RowGrip from './RowGrip.svelte';
  import type { MultipleTextPartProps } from './MultipleTextPart.type';
  import type { MoveDirection } from './reorder';

  let {
    value,
    id,
    multilingual,
    isTranslationsVisible,
    disabled,
    minItems,
    maxItems,
    describedBy,
    translationInfoId,
    invalid,
    onChange
  }: MultipleTextPartProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // `locale` here is the i18n plain-string locale from ComponentContext (NOT the flattened AppContext rune handle); read off `ctx` to keep the audit grep clean.
  const ctx = getComponentContext();
  const { locales, t } = ctx;
  const currentLocale = ctx.locale;

  /**
   * The key a non-multilingual row's single text is stored under. Rows are held in one uniform shape — a record keyed by locale — so that emptiness, ordering and emission are decided by ONE rule in both modes rather than by two that could drift apart. This key is internal and never emitted; the plain branch of `emit` unwraps it.
   */
  const PLAIN = '';

  /** The locales a row renders a field for, displayed locale first. A single plain field otherwise. */
  const fieldLocales = $derived(
    multilingual ? [currentLocale, ...locales.filter((l) => l !== currentLocale)] : [PLAIN]
  );

  ////////////////////////////////////////////////////////////////////
  // State
  ////////////////////////////////////////////////////////////////////

  /** The minimum number of rows to render / keep. Never below 1. */
  const floor = $derived(Math.max(minItems ?? 1, 1));

  /**
   * Local rows array, initialized from the `value` prop and padded with empty rows up to the floor. Non-reactive to later prop changes by design (the value is edited in place here and emitted via `onChange`), mirroring the `Input` "clone the initial value" convention.
   */
  let rows = $state<Array<Record<string, string>>>(initRows());

  function initRows(): Array<Record<string, string>> {
    const initial = (Array.isArray(value) ? value : []).map((row) => toRow(row));
    // Pad to the floor: `minItems > 1` renders `minItems` rows initially.
    while (initial.length < Math.max(minItems ?? 1, 1)) initial.push({});
    return initial;
  }

  /**
   * Read one authored row into the uniform record shape. A plain string arriving in multilingual mode is read as the displayed locale's text — the same accommodation `Input` makes when a single-language multilingual kind receives a plain string, and what keeps answers written before this kind existed readable.
   */
  function toRow(row: string | LocalizedString): Record<string, string> {
    if (!multilingual) return { [PLAIN]: typeof row === 'string' ? row : '' };
    if (typeof row === 'string') return { [currentLocale]: row };
    return isLocalizedString(row) ? { ...row } : {};
  }

  const isDisabled = $derived(!!disabled);
  /** Add is disabled once the row count reaches `maxItems`. */
  const canAdd = $derived(maxItems == null || rows.length < maxItems);
  /** Removal is prevented below the floor. */
  const canRemove = $derived(rows.length > floor);

  ////////////////////////////////////////////////////////////////////
  // Value handling
  ////////////////////////////////////////////////////////////////////

  /**
   * Emit the current rows with empty rows dropped, order preserved, duplicates kept (no dedup / Set). All-empty → `[]` (empty/absent answer). Values are opaque strings — no numeric coercion. In multilingual mode a row survives when ANY locale is non-empty, and carries only the locales that are.
   */
  function emit(): void {
    if (!multilingual) {
      onChange?.(rows.map((row) => row[PLAIN] ?? '').filter((text) => text.trim() !== ''));
      return;
    }
    const next = new Array<LocalizedString>();
    for (const row of rows) {
      const localized: LocalizedString = {};
      for (const [locale, text] of Object.entries(row)) {
        if (text.trim() !== '') localized[locale] = text;
      }
      if (Object.keys(localized).length > 0) next.push(localized);
    }
    onChange?.(next);
  }

  /** The text currently shown in one row's field for `locale`. */
  function fieldValue(index: number, locale: string): string {
    return rows[index]?.[locale] ?? '';
  }

  function handleInput(index: number, locale: string, event: Event): void {
    rows[index][locale] = (event.currentTarget as HTMLInputElement).value;
    emit();
  }

  function addRow(): void {
    if (isDisabled || !canAdd) return;
    rows = [...rows, {}];
    emit();
  }

  /** The text of a row in its first field, which names the row in an announcement. */
  function rowText(row: Record<string, string> | undefined): string {
    return row?.[fieldLocales[0]]?.trim() ?? '';
  }

  /**
   * Remove a row and announce it, by its text when it has one. Focus goes to the previous row's first field, or to the first row's when the first row is removed: that field remains after the removal, so focus moves there first and never falls to the page.
   */
  async function removeRow(index: number): Promise<void> {
    if (isDisabled || !canRemove) return;
    const text = rowText(rows[index]);
    fieldAt(Math.max(index - 1, 0))?.focus();
    rows = rows.filter((_, i) => i !== index);
    emit();
    await tick();
    if (!fieldAt(0)) root?.querySelector<HTMLElement>('[data-row-part="add"]')?.focus();
    announcer.announce(
      text
        ? t('components.multipleTextInput.namedItemRemoved', { text })
        : t('components.multipleTextInput.itemRemoved', { position: String(index + 1) })
    );
  }

  /**
   * Swap a row with its neighbour in `direction` (reorder allowed even at the floor), move focus to the moved row's button of the same direction, or to its other button when that one is now disabled, and announce the row, by its text when it has one, and its new position.
   */
  async function moveRow(index: number, direction: MoveDirection): Promise<void> {
    if (isDisabled) return;
    const next = swapAdjacent(rows, index, direction);
    if (next) await reordered(next, direction === 'up' ? index - 1 : index + 1, direction);
  }

  /** Take in a new order, focus the moved row's button of `direction` and announce the row's new position. */
  async function reordered(next: typeof rows, to: number, direction: MoveDirection): Promise<void> {
    rows = next;
    emit();
    await tick();
    focusMoveButton((d) => moveButtonAt(to, d), direction);
    const text = rowText(rows[to]);
    const where = { position: String(to + 1), count: String(rows.length) };
    announcer.announce(
      text
        ? t('components.multipleTextInput.namedItemMoved', { text, ...where })
        : t('components.multipleTextInput.itemMoved', where)
    );
  }

  ////////////////////////////////////////////////////////////////////
  // Keyboard navigation
  ////////////////////////////////////////////////////////////////////

  /** The part's root, inside which the rows' fields and buttons are found. */
  let root: HTMLElement | undefined = $state();

  const announcer = createLiveAnnouncer();

  /**
   * Move focus to the first row's first field. Does nothing when no field is rendered.
   */
  export function focus(): void {
    fieldAt(0)?.focus();
  }

  /** The first field of the row at `index`, as rendered now. */
  function fieldAt(index: number): HTMLElement | null | undefined {
    return root?.querySelector<HTMLElement>(`[data-row-part="field"][data-row-index="${index}"]`);
  }

  /** The Move up or Move down button of the row at `index`, as rendered now. */
  function moveButtonAt(index: number, direction: MoveDirection): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(`[data-row-part="move-${direction}"][data-row-index="${index}"]`);
  }

  /** The name of a row's position, e.g. "item 2 of 3". */
  function positionOf(index: number): string {
    return itemPosition(t, index, rows.length);
  }

  ////////////////////////////////////////////////////////////////////
  // Dragging and layout
  ////////////////////////////////////////////////////////////////////

  const drag = createPointerDrag({
    ids: () => rows.map((_, i) => String(i)),
    idOf: (handle) => handle.dataset.rowId,
    items: (zone) => [...zone.querySelectorAll<HTMLElement>('[data-row]')],
    sourceSelector: '[data-row]',
    ghostStripped: ['data-row', 'data-row-id', 'data-row-part', 'data-row-index'],
    onDrop: (rowId, gap) => {
      const from = Number(rowId);
      const to = gap > from ? gap - 1 : gap;
      const next = [...rows];
      next.splice(to, 0, ...next.splice(from, 1));
      void reordered(next, to, 'up');
    }
  });
  const canMove = $derived(!isDisabled && rows.length > 1);
  const translated = $derived(multilingual && isTranslationsVisible);
</script>

{#snippet field(index: number, locale: string, localeIndex: number, className: string)}
  {#if multilingual}
    <!-- svelte-ignore a11y_label_has_associated_control -->
    <label id="{id}-label-{index}-{locale}" lang={locale} class={translated ? insideLabelClass[bed.knobs.height as 'slight'] : 'sr-only'}
      >{t(assertTranslationKey(`lang.${locale}`))}</label>
  {/if}
  <input
    type="text"
    data-testid="multiple-text-row"
    data-row-part={localeIndex === 0 ? 'field' : undefined}
    data-row-index={localeIndex === 0 ? index : undefined}
    id={multilingual ? `${id}-${index}-${locale}` : `${id}-${index}`}
    lang={multilingual ? locale : undefined}
    aria-labelledby={multilingual
      ? `${id}-label ${id}-label-${index}-${locale} ${id}-position-${index}`
      : `${id}-label ${id}-position-${index}`}
    aria-describedby={idRefs(describedBy, index === 0 && localeIndex === 0 ? translationInfoId : undefined)}
    aria-invalid={invalid ? 'true' : undefined}
    disabled={isDisabled}
    class={className}
    value={fieldValue(index, locale)}
    oninput={(e) => handleInput(index, locale, e)} />
{/snippet}

<div class="flex flex-col" bind:this={root}>
  <!-- Rows are rendered by position, so a move or a removal moves no focused element -->
  <div class="flex flex-col {translated ? 'gap-8' : ''}" {@attach canMove && !translated ? drag.zone : undefined}>
    {#each rows as _row, index (index)}
      {@const position = positionOf(index)}
      {#if translated}
        <!-- One item: its number, and its text in each language joined to it -->
        <div class={numberedClass}>
          <span id="{id}-position-{index}" class="sr-only">{position}</span>
          <RankNumber rank={index + 1} max={rows.length} />
          <div class="flex min-w-0 grow flex-col">
            {#each fieldLocales as locale, localeIndex (locale)}
              <div class={overlapClass(localeIndex)}>
                {@render field(index, locale, localeIndex, cn(fieldClass, tallInputClass[bed.knobs.height as 'slight'], cornerClass(localeIndex, fieldLocales.length)))}
              </div>
            {/each}
          </div>
        </div>
      {:else}
        <div class={cn(overlapClass(index), numberedClass)}>
          <RankNumber rank={index + 1} max={rows.length} />
          <div class={cn(rowClass, 'group/row min-w-0 grow', cornerClass(index, rows.length))} data-row class:opacity-40={drag.draggingId === String(index)}>
          <span id="{id}-position-{index}" class="sr-only">{position}</span>
          {#if canMove}
            <RowGrip {index} count={rows.length} rowId={String(index)} gap={drag.gap} handle={drag.handle} />
          {/if}
          {@render field(index, fieldLocales[0], 0, cn(rowInputClass, !canMove && 'px-md'))}
          {#if !isDisabled}
            <!-- While the text is edited the buttons take no room, but Tab still reaches them, which shows them again -->
            <RowButtons
              {index}
              count={rows.length}
              testId="multiple-text"
              class="group-has-[input:focus]/row:sr-only"
              names={{
                up: canMove ? t('components.multipleTextInput.moveUp', { position }) : undefined,
                down: canMove ? t('components.multipleTextInput.moveDown', { position }) : undefined,
                remove: canRemove ? t('components.multipleTextInput.remove', { position }) : undefined
              }}
              onMove={(direction) => moveRow(index, direction)}
              onRemove={() => removeRow(index)} />
          {/if}
          </div>
        </div>
      {/if}
    {/each}
  </div>

  {#if !isDisabled}
    <div class="mt-4 {numberedClass}">
      <RankNumber max={rows.length} />
      <Button
        type="button"
        variant="normal"
        icon="add"
        iconPos="left"
        text={t('components.multipleTextInput.add')}
        data-testid="multiple-text-add"
        data-row-part="add"
        class="!w-auto"
        disabled={!canAdd}
        onclick={addRow} />
    </div>
  {/if}

  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="multiple-text-status">
    {announcer.message}
  </div>
</div>
