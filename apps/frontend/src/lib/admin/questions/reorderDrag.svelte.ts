import type { Attachment } from 'svelte/attachments';

/**
 * Pointer dragging over one zone of the Admin App's question reorder: the categories, or the questions of one category. It is the zone-scoped counterpart of the ranking sortable in `#lib/components/ranking/sortable.svelte.ts`, which it does not import: that one is bound to a `MultiSelection` with a pool of unranked choices and ships with the voter app.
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
 * Create pointer dragging over one zone, for mouse, pen and touch alike. To be called while a component is initialised: `gap` and `draggingId` are reactive.
 *
 * One press is tracked at a time, and its moves, release and Escape are heard on `window`, so a pointer that leaves the handle, the zone or the window cannot leave a drag half-ended. A release, Escape, a window blur, a mouse move with no button held, a new press and the removal of the pressed handle each end it, remove the window listeners and the ghost.
 *
 * - A drag starts only from an item's handle, on every pointer type, and only after `DRAG_THRESHOLD` pixels. The pointer click that ends a drag is swallowed; a keyboard activation never is.
 * - The zone's items are its `[data-reorder-item]` elements whose nearest `[data-reorder-zone]` is this zone, so a zone nested inside an item is not counted.
 * - A release more than `ZONE_TOLERANCE` pixels outside the zone, or at one of the dragged item's own gaps, moves nothing.
 * - While dragging, a stripped, inert clone of the dragged item, marked `data-drag-ghost`, follows the pointer, inside the dialog that holds the zone if there is one.
 * - The Escape that cancels a drag is consumed, so a dialog or drawer holding the zone stays open.
 * @param options - The zone's ids, the move, the drop callback and the disabled state.
 * @returns The sortable.
 */
export function createZoneSortable({ ids, move, onDrop, disabled }: ZoneSortableOptions): ZoneSortable {
  let gap = $state<number>();
  let draggingId = $state<string>();
  let zoneEl: HTMLElement | undefined;
  let press:
    | {
        x: number;
        y: number;
        id: string;
        pointerId: number;
        node: HTMLElement;
        ghost?: HTMLElement;
        dx: number;
        dy: number;
      }
    | undefined;
  /** The handle whose next pointer click is swallowed, because it is the click that ends a drag. */
  let suppressClickOn: HTMLElement | undefined;

  /**
   * Swallow the pointer click that the release of a drag sends to `node`. The browser sends it in the same task as the release, so the suppression expires in the next task.
   * @param released - Whether the pointer is already released; if not, the suppression expires after its release.
   */
  function suppressReleaseClick(node: HTMLElement, released: boolean): void {
    suppressClickOn = node;
    function expire(): void {
      setTimeout(() => {
        if (suppressClickOn === node) suppressClickOn = undefined;
      }, 0);
    }
    if (released) expire();
    else window.addEventListener('pointerup', expire, { once: true });
  }

  function overZone(x: number, y: number): boolean {
    const r = zoneEl?.getBoundingClientRect();
    return (
      !!r &&
      x >= r.left - ZONE_TOLERANCE &&
      x <= r.right + ZONE_TOLERANCE &&
      y >= r.top - ZONE_TOLERANCE &&
      y <= r.bottom + ZONE_TOLERANCE
    );
  }

  function begin(e: PointerEvent): void {
    if (!press) return;
    const { node } = press;
    draggingId = press.id;
    try {
      node.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone or capture is unsupported; the window listeners still end the press
    }
    const source = node.closest<HTMLElement>('[data-reorder-item]') ?? node;
    const r = source.getBoundingClientRect();
    const ghost = source.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      margin: '0',
      pointerEvents: 'none',
      opacity: '0.9'
    });
    ghost.classList.add('z-50', 'shadow-lg');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    for (const el of [ghost, ...ghost.querySelectorAll<HTMLElement>('*')]) {
      el.removeAttribute('id');
      for (const attr of GHOST_STRIPPED) el.removeAttribute(attr);
    }
    ghost.dataset.dragGhost = '';
    // Inside a modal dialog, which is in the top layer, a ghost outside it would be painted beneath it
    (zoneEl?.closest('dialog') ?? document.body).append(ghost);
    press.ghost = ghost;
    press.dx = press.x - r.left;
    press.dy = press.y - r.top;
  }

  function onMove(e: PointerEvent): void {
    if (!press || e.pointerId !== press.pointerId) return;
    // A mouse released outside the window sends no pointerup
    if (e.pointerType === 'mouse' && e.buttons === 0) return end();
    if (!press.ghost) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_THRESHOLD) return;
      begin(e);
    }
    e.preventDefault();
    press.ghost!.style.left = `${e.clientX - press.dx}px`;
    press.ghost!.style.top = `${e.clientY - press.dy}px`;
    const raw = zoneEl && overZone(e.clientX, e.clientY) ? gapAt(zoneEl, e.clientY) : undefined;
    gap = visibleGap(ids().indexOf(press.id), raw);
  }

  function onUp(e: PointerEvent): void {
    if (!press || e.pointerId !== press.pointerId) return;
    const dropped = draggingId;
    const at = gap;
    if (dropped !== undefined) suppressReleaseClick(press.node, true);
    end();
    if (dropped === undefined || at === undefined) return;
    const from = ids().indexOf(dropped);
    if (from < 0) return;
    const toIndex = at > from ? at - 1 : at;
    move(dropped, toIndex);
    onDrop?.(dropped, toIndex);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !press) return;
    if (draggingId !== undefined) {
      // The Escape cancels the drag only: a dialog or drawer holding the zone must not close on it too
      e.preventDefault();
      e.stopPropagation();
      suppressReleaseClick(press.node, false);
    }
    end();
  }

  /** No text selection or native drag while a press is tracked: either would steal the pointer. */
  function prevent(e: Event): void {
    e.preventDefault();
  }

  function end(): void {
    if (!press) return;
    press.ghost?.remove();
    press = undefined;
    draggingId = undefined;
    gap = undefined;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('keydown', onKey, { capture: true });
    window.removeEventListener('blur', end);
    document.removeEventListener('selectstart', prevent);
    document.removeEventListener('dragstart', prevent);
  }

  return {
    get gap() {
      return gap;
    },
    get draggingId() {
      return draggingId;
    },
    zone: () => (node) => {
      zoneEl = node;
      node.dataset.reorderZone = '';
      return () => {
        if (zoneEl === node) zoneEl = undefined;
      };
    },
    handle: (id) => (node) => {
      function down(e: PointerEvent): void {
        // A new press is never the release of the last drag
        suppressClickOn = undefined;
        if (e.button !== 0 || disabled?.() || !ids().includes(id)) return;
        end();
        press = { x: e.clientX, y: e.clientY, id, pointerId: e.pointerId, node, dx: 0, dy: 0 };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', end);
        window.addEventListener('keydown', onKey, { capture: true });
        window.addEventListener('blur', end);
        document.addEventListener('selectstart', prevent);
        document.addEventListener('dragstart', prevent);
      }
      function click(e: MouseEvent): void {
        // A click with `detail` 0 comes from the keyboard, never from the release of a drag
        if (suppressClickOn !== node || e.detail === 0) return;
        suppressClickOn = undefined;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
      node.addEventListener('pointerdown', down);
      node.addEventListener('click', click, { capture: true });
      return () => {
        if (press?.node === node) end();
        node.removeEventListener('pointerdown', down);
        node.removeEventListener('click', click, { capture: true });
      };
    }
  };
}

/** Pixels the pointer must travel before a press becomes a drag, the ranking sortable's value. */
const DRAG_THRESHOLD = 6;

/** How far outside the drop zone, in pixels, a release still drops, the ranking sortable's value. */
const ZONE_TOLERANCE = 24;

/** The attributes the ghost loses, besides `id`, so that no query for an item, a control or a test id finds it. */
const GHOST_STRIPPED = [
  'data-reorder-item',
  'data-reorder-zone',
  'data-testid',
  'data-index',
  'data-move',
  'data-zone'
];

/** The gap of `zone` nearest to `clientY`, by the midpoints of its own items. */
function gapAt(zone: HTMLElement, clientY: number): number {
  const rows = [...zone.querySelectorAll<HTMLElement>('[data-reorder-item]')].filter(
    (row) => row.parentElement?.closest('[data-reorder-zone]') === zone
  );
  const index = rows.findIndex((row) => {
    const r = row.getBoundingClientRect();
    return clientY < r.top + r.height / 2;
  });
  return index < 0 ? rows.length : index;
}

/**
 * The insertion cue to show for `gap`: none where a drop would leave the order as it is, right above or below the dragged item.
 * @param from - The dragged item's index, or -1.
 * @param gap - The gap under the pointer.
 * @returns `gap`, or `undefined` when there is no gap, the item is not in the zone or the gap is one of its own.
 */
function visibleGap(from: number, gap: number | undefined): number | undefined {
  if (gap === undefined || from < 0) return undefined;
  return gap === from || gap === from + 1 ? undefined : gap;
}
