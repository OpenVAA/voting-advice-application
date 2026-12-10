import type { Id } from '@openvaa/core';
import type { Attachment } from 'svelte/attachments';
import type { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';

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

/** Pixels the pointer must travel before a press becomes a drag, so a click or tap still activates the element. */
const DRAG_THRESHOLD = 6;

/** How far outside the drop zone, in pixels, a release still drops. */
const ZONE_TOLERANCE = 24;

/** The data attributes the ghost loses, so that no query for a row or a control finds it. */
const GHOST_STRIPPED = ['data-ranked-item', 'data-pool-item', 'data-item-id', 'data-index', 'data-move', 'data-remove'];

/** The gap of the ranking `zone` nearest to `clientY`, by the rows' midpoints. */
function gapAt(zone: HTMLElement, clientY: number): number {
  const rows = [...zone.querySelectorAll<HTMLElement>('[data-ranked-item]')];
  const index = rows.findIndex((row) => {
    const r = row.getBoundingClientRect();
    return clientY < r.top + r.height / 2;
  });
  return index < 0 ? rows.length : index;
}

/** Drop `id` into `gap`: add it there from the pool, or move it there within the ranking. Calls `done` only when the ranking changed. */
function drop(selection: OrderedSelection<{ id: Id }>, id: Id, gap: number, done: SortableDone): void {
  const from = selection.indexOf(id);
  if (from < 0) {
    const at = selection.add(id, gap);
    if (at >= 0) done(id, at + 1, 'pool');
  } else {
    const at = selection.move(id, gap > from ? gap - 1 : gap);
    if (at >= 0) done(id, at + 1, 'ranking');
  }
}

/**
 * The insertion cue to show for `gap`: none where a drop would leave the ranking as it is, right above or below the dragged row itself.
 * @param selection - The ranking.
 * @param id - The dragged choice.
 * @param gap - The gap under the pointer.
 * @returns `gap`, or `undefined` when there is no drag, no gap or the gap is one of the dragged row's own.
 */
export function visibleGap(
  selection: OrderedSelection<{ id: Id }>,
  id: Id | undefined,
  gap: number | undefined
): number | undefined {
  if (gap === undefined || id === undefined) return undefined;
  const from = selection.indexOf(id);
  return from >= 0 && (gap === from || gap === from + 1) ? undefined : gap;
}

/**
 * Create pointer dragging for `selection`, for mouse, pen and touch alike. To be called while a component is initialised: `gap` and `draggingId` are reactive.
 *
 * One press is tracked at a time, whichever handle it began on, and its moves, release and Escape are heard on `window`, so a pointer that leaves the handle, the list or the window cannot leave a drag half-ended. A release, Escape, a window blur, a mouse move with no button held, a new press and the removal of the pressed handle each end it, remove the window listeners and the ghost.
 *
 * - A press becomes a drag only after `DRAG_THRESHOLD` pixels, so a click or tap still activates the element, and the pointer click that ends a drag is swallowed; a keyboard activation never is.
 * - On touch only a ranked row's handle drags: a swipe that starts on a pool element scrolls the page, and a tap on it is a click.
 * - A release more than `ZONE_TOLERANCE` pixels outside the zone, or at one of the dragged row's own gaps, drops nothing.
 * - While dragging, a stripped, inert clone of the dragged row, marked `data-drag-ghost`, follows the pointer, inside the dialog that holds the zone if there is one.
 * - The Escape that cancels a drag is consumed, so a dialog or drawer holding the list stays open.
 * @param selection - The ranking the drops change.
 * @param done - Called after each drop that changed the ranking.
 * @returns The sortable.
 */
export function createPointerSortable(selection: OrderedSelection<{ id: Id }>, done: SortableDone): Sortable {
  let gap = $state<number>();
  let draggingId = $state<Id>();
  let zoneEl: HTMLElement | undefined;
  let press:
    | {
        x: number;
        y: number;
        id: Id;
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
   * Swallow the pointer click that the release of a drag sends to `node`. The browser sends it in the same task as the release, so the suppression expires in the next task: a release that sends no click leaves nothing to swallow a later click.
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
    const source = node.closest<HTMLElement>('[data-drag-source]') ?? node;
    const r = source.getBoundingClientRect();
    const ghost = source.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      margin: '0',
      pointerEvents: 'none',
      opacity: '0.9',
      zIndex: '1000',
      boxShadow: '0 4px 12px rgb(0 0 0 / .25)'
    });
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
    gap = visibleGap(selection, press.id, raw);
  }

  function onUp(e: PointerEvent): void {
    if (!press || e.pointerId !== press.pointerId) return;
    const dropped = draggingId;
    const at = gap;
    if (dropped !== undefined) suppressReleaseClick(press.node, true);
    end();
    if (dropped !== undefined && at !== undefined) drop(selection, dropped, at, done);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !press) return;
    if (draggingId !== undefined) {
      // The Escape cancels the drag only: a dialog or drawer holding the list must not close on it too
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
    zone: (node) => {
      zoneEl = node;
      return () => {
        if (zoneEl === node) zoneEl = undefined;
      };
    },
    handle: (node) => {
      function down(e: PointerEvent): void {
        // A new press is never the release of the last drag
        suppressClickOn = undefined;
        if (e.button !== 0) return;
        // On touch only a ranked row's handle drags: a swipe on a pool element scrolls the page, and a tap adds it
        if (e.pointerType === 'touch' && !node.closest('[data-ranked-item]')) return;
        end();
        press = { x: e.clientX, y: e.clientY, id: node.dataset.itemId!, pointerId: e.pointerId, node, dx: 0, dy: 0 };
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
