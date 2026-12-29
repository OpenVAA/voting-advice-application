import { createPointerDrag, landingIndex } from '#lib/utils/pointerSortable.svelte.ts';
import type { Attachment } from 'svelte/attachments';

/**
 * Pointer dragging over one zone of the Admin App's question reorder: the categories, or the questions of one category.
 */

/** Pointer dragging over one zone. */
export type ZoneSortable = {
  /** The gap under the pointer while a drop there would change the order, 0 being before the first item; for the insertion cue. */
  readonly gap: number | undefined;
  /** The id of the item being dragged. */
  readonly draggingId: string | undefined;
  /** The attachment for an item's drag handle, the only element a drag starts from. The handle lies inside its item's `[data-reorder-item]` element. */
  handle: (id: string) => Attachment<HTMLElement>;
  /** The attachment for the element holding the zone's items, the drop zone. It marks the element `data-reorder-zone`. */
  zone: () => Attachment<HTMLElement>;
};

/** The options of {@link createZoneSortable}. */
export type ZoneSortableOptions = {
  /** The zone's item ids in their current order. */
  ids: () => ReadonlyArray<string>;
  /** Move an item to an index of the zone; called on a drop that changes the order. */
  move: (id: string, toIndex: number) => void;
  /** Called after `move` for a drop, with the same arguments. */
  onDrop?: (id: string, toIndex: number) => void;
  /** Whether presses are ignored, such as while the order is being saved. */
  disabled?: () => boolean;
};

/**
 * Create pointer dragging over one zone, for mouse, pen and touch alike, over the shared engine of `#lib/utils/pointerSortable.svelte.ts`. To be called while a component is initialised: `gap` and `draggingId` are reactive.
 *
 * - A drag starts only from an item's handle, on every pointer type, and never while `disabled`.
 * - The zone's items are its `[data-reorder-item]` elements whose nearest `[data-reorder-zone]` is this zone, so a zone nested inside an item is not counted. The ghost is a clone of the handle's item.
 * @param options - The zone's ids, the move, the drop callback and the disabled state.
 * @returns The sortable.
 */
export function createZoneSortable({ ids, move, onDrop, disabled }: ZoneSortableOptions): ZoneSortable {
  const handleIds = new WeakMap<HTMLElement, string>();
  const drag = createPointerDrag({
    ids,
    idOf: (handle) => {
      const id = handleIds.get(handle);
      return id !== undefined && ids().includes(id) ? id : undefined;
    },
    items: (zone) =>
      [...zone.querySelectorAll<HTMLElement>('[data-reorder-item]')].filter(
        (row) => row.parentElement?.closest('[data-reorder-zone]') === zone
      ),
    sourceSelector: '[data-reorder-item]',
    ghostStripped: GHOST_STRIPPED,
    canStart: () => !disabled?.(),
    onDrop: (id, gap) => {
      const from = ids().indexOf(id);
      if (from < 0) return;
      const toIndex = landingIndex(from, gap);
      move(id, toIndex);
      onDrop?.(id, toIndex);
    }
  });
  return {
    get gap() {
      return drag.gap;
    },
    get draggingId() {
      return drag.draggingId;
    },
    zone: () => (node) => {
      node.dataset.reorderZone = '';
      return drag.zone(node);
    },
    handle: (id) => (node) => {
      handleIds.set(node, id);
      return drag.handle(node);
    }
  };
}

/** The attributes the ghost loses, besides `id`, so that no query for an item, a control or a test id finds it. */
const GHOST_STRIPPED = [
  'data-reorder-item',
  'data-reorder-zone',
  'data-testid',
  'data-index',
  'data-move',
  'data-zone'
];
