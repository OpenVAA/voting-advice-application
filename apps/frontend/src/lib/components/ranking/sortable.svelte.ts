import { createPointerDrag, landingIndex, visibleGap as visibleGapAt } from '#lib/utils/pointerSortable.svelte.ts';
import type { Id } from '@openvaa/core';
import type { Attachment } from 'svelte/attachments';
import type { MultiSelection } from '#lib/utils/multiSelection.svelte.ts';
import type { PointerDragOptions } from '#lib/utils/pointerSortable.svelte.ts';

/**
 * Pointer dragging for a ranking: a choice is dragged from the pool or within the ranking and dropped into a gap of the ranking.
 */
export type Sortable = {
  /** The gap under the pointer while a drop there would change the ranking, 0 being before the first row; for the insertion cue. */
  readonly gap: number | undefined;
  /** The id of the choice being dragged. */
  readonly draggingId: Id | undefined;
  /** Attach to each element a drag starts from. It carries the choice's id in `data-item-id`; a ranked row's handle lies inside its `[data-ranked-item]` row. */
  handle: Attachment<HTMLElement>;
  /** Attach to the element holding the ranked rows, the drop zone. */
  zone: Attachment<HTMLElement>;
};

/**
 * Called after a drop that changed the ranking.
 * @param id - The dropped choice.
 * @param rank - Its 1-based rank after the drop.
 * @param from - Whether it came from the pool or moved within the ranking.
 */
export type SortableDone = (id: Id, rank: number, from: 'pool' | 'ranking') => void;

/**
 * Create pointer dragging for `selection`, for mouse, pen and touch alike, over the shared engine of `#lib/utils/pointerSortable.svelte.ts`. To be called while a component is initialised: `gap` and `draggingId` are reactive.
 *
 * - The ranking's rows are its `[data-ranked-item]` elements, and the ghost is a clone of the handle's `[data-drag-source]` ancestor.
 * - On touch only a ranked row's handle drags: a swipe that starts on a pool element scrolls the page, and a tap on it is a click.
 * - A drop from the pool adds the choice at the gap; a drop within the ranking moves it there.
 * @param selection - The ranking the drops change.
 * @param done - Called after each drop that changed the ranking.
 * @returns The sortable.
 */
export function createPointerSortable(selection: MultiSelection<{ id: Id }>, done: SortableDone): Sortable {
  return createPointerDrag<Id>({
    ...RANKED_ROWS,
    ids: () => selection.selected.map(({ id }) => id),
    // On touch only a ranked row's handle drags: a swipe on a pool element scrolls the page, and a tap adds it
    canStart: (e, handle) => e.pointerType !== 'touch' || !!handle.closest('[data-ranked-item]'),
    onDrop: (id, gap) => drop(selection, id, gap, done)
  });
}

/** How the drag engine reads the rows of an ordered list: `[data-ranked-item]` rows, dragged by a handle that carries the row's id in `data-item-id`. */
export const RANKED_ROWS: Pick<PointerDragOptions, 'idOf' | 'items' | 'sourceSelector' | 'ghostStripped'> = {
  idOf: (handle) => handle.dataset.itemId,
  items: (zone) => [...zone.querySelectorAll<HTMLElement>('[data-ranked-item]')],
  sourceSelector: '[data-drag-source]',
  ghostStripped: ['data-ranked-item', 'data-pool-item', 'data-item-id', 'data-index', 'data-move', 'data-remove']
};

/**
 * The insertion cue to show for `gap`: none where a drop would leave the ranking as it is, right above or below the dragged row itself.
 * @param selection - The ranking.
 * @param id - The dragged choice.
 * @param gap - The gap under the pointer.
 * @returns `gap`, or `undefined` when there is no drag, no gap or the gap is one of the dragged row's own.
 */
export function visibleGap(
  selection: MultiSelection<{ id: Id }>,
  id: Id | undefined,
  gap: number | undefined
): number | undefined {
  return id === undefined ? undefined : visibleGapAt(selection.indexOf(id), gap);
}

/** Drop `id` into `gap`: add it there from the pool, or move it there within the ranking. Calls `done` only when the ranking changed. */
function drop(selection: MultiSelection<{ id: Id }>, id: Id, gap: number, done: SortableDone): void {
  const from = selection.indexOf(id);
  if (from < 0) {
    const at = selection.add(id, gap);
    if (at >= 0) done(id, at + 1, 'pool');
  } else {
    const at = selection.move(id, landingIndex(from, gap));
    if (at >= 0) done(id, at + 1, 'ranking');
  }
}
