<!--
@component An input that ranks choices in order of preference. The choices not yet ranked form a pool below the ranking; pressing one adds it to the end of the ranking, and each ranked row has a Move up and a Move down button.

How many choices must be ranked follows the effective bounds of `minSelections` and `maxSelections` (`getEffectiveSelectionBounds` from `@openvaa/data`). The component uses them to choose its controls, the cap and the colour of the count sentence only: the caller decides whether a value is valid.

- Where a partial ranking is allowed each ranked row has a Remove button. Where every choice must be ranked a ranked choice cannot be removed, and a Start over button empties the ranking while anything is ranked.
- At the effective maximum the pool is hidden and a sentence names the cap and how to rank another choice.
- A sentence below the input states how many choices to rank, until every choice is ranked. With `warnUnmetConstraint` it is drawn in the warning colour while the number ranked is outside the bounds.
- While nothing is ranked a hint says to pick the choices in order of preference, followed by `hint` when it is given.
- `locked` shows the ranking as `RankingDisplay` does, with no control. `disabled` renders every control disabled.
- `rangeLabels`, when given and not blank, are shown above and below the ranking, outside the area a drag drops on.

### Properties
See `RankingInput.type.ts`. Any valid attributes of a `<div>` element are passed to the group; an `aria-describedby` is placed before the group's own descriptions.

### Bindable functions
- `focus`: Moves focus to the first pool row, else to the first enabled control of the first ranked row, else to Start over.

### Accessibility
- The input is a group named by `label` unless `aria-labelledby` is given. It contains no heading: the page that hosts it owns the outline.
- Each pool row is a native button named after the choice, the rank it would take and `label`, so Enter and Space add it as a click does. VoiceOver names only the pool's list when Tab enters the input, so the name carries the question.
- The ranked rows are rendered by their position, so a move changes the rows' text rather than moving a row, and the focused button keeps focus.
- Each row's buttons are named after the action, the choice, its rank of the ranks asked for and `label`. Each move button is disabled at its end of the ranking.
- After an add focus goes to the pool row that took the added one's place, else to the previous one; once the pool is gone, to the added row's Move up.
- After a move focus goes to the moved row's button of the same direction, or to its other button when that one is now disabled.
- After a removal focus goes to the Remove of the row now at that position, else to the previous row's, else to the first pool row; after Start over, to the first pool row. Focus never falls to the page or to a heading.
- The range labels, then the count sentence, and the cap sentence while it is shown, describe the group; the count sentence also describes each pool row.
- Ranked rows, by their handle, and pool rows drag with a mouse or a pen; on touch only a ranked row's handle drags, so a swipe that starts on the pool scrolls the page and a tap adds the row. A cue shows where a drop would land; a release at the dragged row's own place or far outside the list, Escape, or leaving the window cancels the drag. Every drag has a button equivalent. After a drop that changes the ranking, focus goes to the dropped row's first enabled control: Move up, Move down, Remove, else Start over.
- An assertive live region, rendered from the start, announces each change: the choice, its rank of the ranks asked for and how many ranks are left. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus.

### Usage
```tsx
<RankingInput label="Policy priorities" options={question.choices} bind:value />
```
-->

<script lang="ts">
  import { getEffectiveSelectionBounds, isSelectionCountWithinBounds } from '@openvaa/data';
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { MultiSelection } from '#lib/utils/multiSelection.svelte.ts';
  import { shownRangeLabels } from './rangeLabels';
  import { RANGE_LABEL_CLASS, RANK_LIST_CLASS, RANK_ROW_CLASS, rankCardClass } from './rankingClasses';
  import RankingDisplay from './RankingDisplay.svelte';
  import RankNumber from './RankNumber.svelte';
  import { createPointerSortable } from './sortable.svelte';
  import type { AnyChoice } from '@openvaa/data';
  import type { RankingInputProps } from './RankingInput.type';

  let {
    id,
    label,
    options,
    minSelections,
    maxSelections,
    value = $bindable([]),
    onChange,
    disabled = false,
    locked = false,
    describedBy,
    'aria-describedby': ariaDescribedBy,
    warnUnmetConstraint = false,
    rangeLabels,
    onShadedBg = false,
    hint,
    ...restProps
  }: RankingInputProps = $props();

  const { t } = getComponentContext();

  const uid = $props.id();
  const baseId = $derived(id ?? uid);

  const bounds = $derived(getEffectiveSelectionBounds(options.length, minSelections, maxSelections));
  /** Whether every choice must be ranked, in which case a ranked choice cannot be returned to the pool. */
  const completeRequired = $derived(bounds.min === options.length);

  const selection = new MultiSelection<AnyChoice>({
    items: () => options,
    value: () => value,
    onChange: (ids) => {
      value = ids;
      onChange?.(ids);
    },
    rules: () => ({ ordered: true, removable: !completeRequired, max: bounds.max })
  });

  /** How many ranks are still to be given, below 0 when a stored value ranks more choices than the effective max. */
  const ranksLeft = $derived(bounds.max - selection.selected.length);
  /** The ranks a rank is counted of: the effective max, or more while the value ranks more choices than that. */
  const rankCount = $derived(Math.max(bounds.max, selection.selected.length));
  /** Whether exactly the effective max is ranked while choices remain, so the pool is replaced by the cap sentence. */
  const capReached = $derived(selection.full && !selection.complete && ranksLeft === 0);
  const showPool = $derived(!selection.complete && !selection.full);
  const showStartOver = $derived(completeRequired && selection.selected.length > 0);

  const announcer = createLiveAnnouncer();

  /** Dragging: a drop that changes the ranking is announced, and focus moves to a control of the dropped row. */
  const sortable = createPointerSortable(selection, (choiceId, rank, from) => {
    const choice = options.find((option) => option.id === choiceId);
    if (!choice) return;
    announcer.announce(from === 'pool' ? addedText(choice, rank) : movedText(choice, rank));
    focusRowAfterUpdate(rank - 1);
  });
  const dragHandle = $derived(disabled ? undefined : sortable.handle);
  const dropZone = $derived(disabled ? undefined : sortable.zone);

  /** The input's root, inside which focus targets are found by their data attributes. */
  let root: HTMLElement | undefined = $state();

  const range = $derived(shownRangeLabels(rangeLabels));

  const countId = $derived(`${baseId}-count`);
  const capId = $derived(`${baseId}-cap`);
  const rangeTopId = $derived(`${baseId}-range-top`);
  const rangeBottomId = $derived(`${baseId}-range-bottom`);
  /** Whether the count sentence is shown: until every choice is ranked. */
  const showCount = $derived(!selection.complete);
  const poolDescription = $derived(idRefs(describedBy, countId));
  const groupDescription = $derived(
    idRefs(
      ariaDescribedBy,
      describedBy,
      !locked && !!range.top && rangeTopId,
      !locked && !!range.bottom && rangeBottomId,
      !locked && showCount && countId,
      !locked && capReached && capId
    )
  );

  /** The sentence stating how many choices to rank. */
  const countText = $derived.by(() => {
    const n = options.length;
    if (bounds.min === n) return t('components.ranking.rankAll', { count: n });
    if (bounds.min === bounds.max) return t('components.ranking.rankTop', { count: bounds.max });
    if (bounds.max === n) return t('components.ranking.rankAtLeast', { count: bounds.min });
    return t('components.ranking.rankRange', { min: bounds.min, max: bounds.max });
  });

  const constraintUnmet = $derived(
    warnUnmetConstraint && !isSelectionCountWithinBounds(selection.selected.length, bounds)
  );

  ////////////////////////////////////////////////////////////////////
  // Names and announcements
  ////////////////////////////////////////////////////////////////////

  /** How many ranks are left; over the effective max, the sentence stating how many choices to rank. */
  function leftText(): string {
    if (ranksLeft > 0) return t('components.ranking.left', { count: ranksLeft });
    return ranksLeft === 0 ? t('components.ranking.complete') : countText;
  }

  function addedText(choice: AnyChoice, rank: number): string {
    return `${t('components.ranking.added', { option: choice.label, rank, count: rankCount })} ${leftText()}`;
  }

  function movedText(choice: AnyChoice, rank: number): string {
    return t('components.ranking.moved', { option: choice.label, rank, count: rankCount });
  }

  ////////////////////////////////////////////////////////////////////
  // Focus
  ////////////////////////////////////////////////////////////////////

  function poolRows(): Array<HTMLButtonElement> {
    return [...(root?.querySelectorAll<HTMLButtonElement>('button[data-pool-item]') ?? [])];
  }

  /** The first enabled control of the ranked row at `index`, in the order Move up, Move down, Remove, else Start over. */
  function rowControl(index: number): HTMLButtonElement | undefined {
    const candidates = ['[data-move="up"]', '[data-move="down"]', '[data-remove]'].map((selector) =>
      root?.querySelector<HTMLButtonElement>(`${selector}[data-index="${index}"]`)
    );
    return candidates.find((button) => button && !button.disabled) ?? startOverButton();
  }

  function startOverButton(): HTMLButtonElement | undefined {
    return root?.querySelector<HTMLButtonElement>('[data-testid="ranking-start-over"]') ?? undefined;
  }

  async function focusRowAfterUpdate(index: number): Promise<void> {
    await tick();
    rowControl(index)?.focus();
  }

  /**
   * Move focus to the first pool row, else to the first enabled control of the first ranked row, else to Start over.
   */
  export function focus(): void {
    const target = poolRows()[0] ?? rowControl(0);
    target?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // Actions
  ////////////////////////////////////////////////////////////////////

  /** Rank a pool row's choice last, announce it and move focus to the pool row now at `poolIndex`, else the previous one, else into the added row. */
  async function handleAdd(choice: AnyChoice, poolIndex: number): Promise<void> {
    const at = selection.add(choice.id);
    if (at < 0) return;
    announcer.announce(addedText(choice, at + 1));
    await tick();
    const rows = poolRows();
    const target = rows.length ? rows[Math.min(poolIndex, rows.length - 1)] : rowControl(at);
    target?.focus();
  }

  /** Move a ranked row, keep focus on the moved row's button of the same direction, else its other one, and announce its new rank. */
  async function handleMove(choice: AnyChoice, direction: 'up' | 'down'): Promise<void> {
    const to = selection.moveBy(choice.id, direction === 'up' ? -1 : 1);
    if (to < 0) return;
    await tick();
    const same = moveButton(direction, to);
    const target = same && !same.disabled ? same : moveButton(direction === 'up' ? 'down' : 'up', to);
    target?.focus();
    announcer.announce(movedText(choice, to + 1));
  }

  /** Return a ranked row's choice to the pool, announce it and move focus to the Remove now at `index`, else the previous one, else the first pool row. */
  async function handleRemove(choice: AnyChoice, index: number): Promise<void> {
    if (!selection.remove(choice.id)) return;
    announcer.announce(`${t('components.ranking.removed', { option: choice.label })} ${leftText()}`);
    await tick();
    const removes = [...(root?.querySelectorAll<HTMLButtonElement>('[data-remove]') ?? [])];
    const target = removes.length ? removes[Math.min(index, removes.length - 1)] : poolRows()[0];
    target?.focus();
  }

  /** Return every ranked choice to the pool, announce it and move focus to the first pool row. */
  async function handleStartOver(): Promise<void> {
    selection.clear();
    announcer.announce(`${t('components.ranking.cleared')} ${leftText()}`);
    await tick();
    poolRows()[0]?.focus();
  }

  function moveButton(direction: 'up' | 'down', index: number): HTMLButtonElement | null | undefined {
    return root?.querySelector<HTMLButtonElement>(`[data-move="${direction}"][data-index="${index}"]`);
  }

  function rowName(action: string, index: number): string {
    return t('components.ranking.rowControl', { action, position: index + 1, count: rankCount, question: label });
  }

  /** A pool row's name: the rank its choice would take, then `label`, because VoiceOver does not read the group's name when Tab enters the pool. */
  function poolRowName(choice: AnyChoice): string {
    return t('components.ranking.rankOption', {
      option: choice.label,
      rank: selection.selected.length + 1,
      question: label
    });
  }
</script>

{#snippet dropCue(position: string)}
  <span
    class={cn('bg-primary pointer-events-none absolute inset-x-0 h-4 rounded-full', position)}
    aria-hidden="true"
    data-testid="drop-cue"></span>
{/snippet}

<div
  bind:this={root}
  role="group"
  aria-label={restProps['aria-labelledby'] ? undefined : label}
  aria-describedby={groupDescription}
  {...concatClass(restProps, 'max-w-md')}>
  {#if locked}
    <RankingDisplay {options} ranked={selection.selected} {rangeLabels} {onShadedBg} />
  {:else}
    {#if range.top}
      <p id={rangeTopId} class={cn(RANGE_LABEL_CLASS, 'mb-sm')} data-testid="ranking-range-top">
        {range.top}
      </p>
    {/if}
    <div class="relative min-h-48" data-testid="ranking-list" {@attach dropZone}>
      {#if selection.selected.length}
        <!-- Rendered by position, not keyed: a keyed row moved in the document drops the focus of its pressed button -->
        <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
        <ol role="list" class={RANK_LIST_CLASS}>
          {#each selection.selected as choice, index}
            <li class={RANK_ROW_CLASS}>
              <RankNumber rank={index + 1} max={rankCount} />
              <div
                class={cn(rankCardClass(onShadedBg), 'gap-x-sm relative flex min-h-32 grow items-center')}
                class:opacity-40={sortable.draggingId === choice.id}
                data-ranked-item
                data-drag-source
                data-item-id={choice.id}
                data-index={index}>
                {#if sortable.gap === index}
                  {@render dropCue('-top-6')}
                {/if}
                {#if sortable.gap === selection.selected.length && index === selection.selected.length - 1}
                  {@render dropCue('-bottom-6')}
                {/if}
                <span
                  class="text-secondary flex cursor-grab touch-none select-none"
                  aria-hidden="true"
                  data-testid="ranking-drag-handle"
                  data-item-id={choice.id}
                  {@attach dragHandle}><Icon name="dragHandle" /></span>
                <!-- The label wraps in the width the buttons leave it, and the row keeps all of them on its middle line. Only a long word is hyphenated: a short one goes to the next line whole. -->
                <span
                  class="min-w-0 grow wrap-anywhere hyphens-auto [-webkit-hyphenate-limit-after:4] [-webkit-hyphenate-limit-before:4] [hyphenate-limit-chars:8_4_4]"
                  data-testid="ranked-label">{choice.label}</span>
                <div class="ms-auto flex shrink-0 items-center">
                  <Button
                    type="button"
                    variant="icon"
                    class="w-touch justify-center px-0"
                    icon="moveUp"
                    text={rowName(t('components.ranking.moveOptionUp', { option: choice.label }), index)}
                    disabled={disabled || index === 0}
                    data-move="up"
                    data-index={index}
                    onclick={() => handleMove(choice, 'up')} />
                  <Button
                    type="button"
                    variant="icon"
                    class="w-touch justify-center px-0"
                    icon="moveDown"
                    text={rowName(t('components.ranking.moveOptionDown', { option: choice.label }), index)}
                    disabled={disabled || index === selection.selected.length - 1}
                    data-move="down"
                    data-index={index}
                    onclick={() => handleMove(choice, 'down')} />
                  {#if !completeRequired}
                    <Button
                      type="button"
                      variant="icon"
                      class="w-touch justify-center px-0"
                      icon="close"
                      text={rowName(t('components.ranking.removeOption', { option: choice.label }), index)}
                      {disabled}
                      data-remove
                      data-index={index}
                      onclick={() => handleRemove(choice, index)} />
                  {/if}
                </div>
              </div>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="p-sm text-secondary relative">
          {t('components.ranking.emptyHint')}{#if hint}{' '}{hint}{/if}
          {#if sortable.gap === 0}
            {@render dropCue('bottom-0')}
          {/if}
        </p>
      {/if}
    </div>
    {#if range.bottom}
      <p id={rangeBottomId} class={cn(RANGE_LABEL_CLASS, 'mt-sm')} data-testid="ranking-range-bottom">
        {range.bottom}
      </p>
    {/if}

    {#if showStartOver}
      <Button
        type="button"
        class="mt-md"
        text={t('components.ranking.startOver')}
        {disabled}
        data-testid="ranking-start-over"
        onclick={handleStartOver} />
    {/if}

    {#if showPool}
      <div class="mt-lg">
        <p id="{baseId}-pool-label" class="small-label mb-sm text-secondary">{t('components.ranking.poolLabel')}</p>
        <ul role="list" class={RANK_LIST_CLASS} aria-labelledby="{baseId}-pool-label" data-testid="ranking-pool">
          {#each selection.pool as choice, index (choice.id)}
            <li class={RANK_ROW_CLASS}>
              <RankNumber max={rankCount} />
              <button
                type="button"
                class={cn(
                  rankCardClass(onShadedBg),
                  'gap-sm focus-visible:outline-primary flex min-h-32 grow cursor-pointer items-center text-start focus-visible:outline-2 focus-visible:outline-offset-2'
                )}
                aria-label={poolRowName(choice)}
                aria-describedby={poolDescription}
                {disabled}
                data-pool-item
                data-drag-source
                data-item-id={choice.id}
                {@attach dragHandle}
                onclick={() => handleAdd(choice, index)}>
                <span class="text-secondary flex" aria-hidden="true"><Icon name="dragHandle" /></span>
                <span class="wrap-anywhere">{choice.label}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if capReached}
      <p id={capId} class="small-label mt-md text-secondary" data-testid="ranking-cap">
        {t('components.ranking.capReached', { count: bounds.max })}
      </p>
    {/if}

    {#if showCount}
      <p
        id={countId}
        class="small-label mt-md {constraintUnmet ? 'text-warning' : 'text-secondary'}"
        data-unmet={constraintUnmet ? 'true' : undefined}
        data-testid="ranking-count">
        {countText}
      </p>
    {/if}
  {/if}

  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="ranking-status">{announcer.message}</div>
</div>
