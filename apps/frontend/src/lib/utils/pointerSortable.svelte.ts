import type { Attachment } from 'svelte/attachments';

/**
 * The pointer engine shared by the sortable lists: a press on a handle becomes a drag past a threshold, a ghost of the dragged item follows the pointer, and a release over the zone drops the item into the gap under the pointer.
 */

/** A pointer drag over one zone. */
export type PointerDrag<TId extends string = string> = {
  /** The gap under the pointer while a drop there would change the order, 0 being before the first item; for the insertion cue. */
  readonly gap: number | undefined;
  /** The id of the item being dragged. */
  readonly draggingId: TId | undefined;
  /** Attach to each element a drag starts from. */
  handle: Attachment<HTMLElement>;
  /** Attach to the element holding the items, the drop zone. */
  zone: Attachment<HTMLElement>;
};

/** The options of {@link createPointerDrag}. */
export type PointerDragOptions<TId extends string = string> = {
  /** The ids of the zone's items in their current order; an item not among them, such as one from outside the zone, has no gaps of its own. */
  ids: () => ReadonlyArray<TId>;
  /** The id of the item a handle drags. */
  idOf: (handle: HTMLElement) => TId | undefined;
  /** The zone's items in order, whose midpoints divide its gaps. */
  items: (zone: HTMLElement) => Array<HTMLElement>;
  /** The selector of the handle's ancestor the ghost is cloned from; the handle itself when none matches. */
  sourceSelector: string;
  /** The attributes the ghost loses, besides `id`, so that no query for an item or a control finds it. */
  ghostStripped: ReadonlyArray<string>;
  /** Whether the item may be dropped into the gap. A gap it refuses shows no cue and takes no drop. @default every gap */
  allows?: (id: TId, gap: number) => boolean;
  /** Whether a primary-button press on `handle` may start a drag. */
  canStart?: (e: PointerEvent, handle: HTMLElement) => boolean;
  /** Called on a release at a gap that changes the order. */
  onDrop: (id: TId, gap: number) => void;
};

/**
 * Create a pointer drag, for mouse, pen and touch alike. To be called while a component is initialised: `gap` and `draggingId` are reactive.
 *
 * One press is tracked at a time, whichever handle it began on, and its moves, release and Escape are heard on `window`, so a pointer that leaves the handle, the zone or the window cannot leave a drag half-ended. A release, Escape, a window blur, a mouse move with no button held, a new press and the removal of the pressed handle each end it, remove the window listeners and the ghost.
 *
 * - A press becomes a drag only after `DRAG_THRESHOLD` pixels, so a click or tap still activates the element, and the pointer click that ends a drag is swallowed; a keyboard activation never is.
 * - A release more than `ZONE_TOLERANCE` pixels outside the zone, or at one of the dragged item's own gaps or one `allows` refuses, drops nothing.
 * - While dragging, a stripped, inert clone of the dragged item, marked `data-drag-ghost`, follows the pointer, inside the dialog that holds the zone if there is one.
 * - The Escape that cancels a drag is consumed, so a dialog or drawer holding the zone stays open.
 * @param options - The zone's ids and items, the ghost's source, the start rule and the drop.
 * @returns The drag.
 */
export function createPointerDrag<TId extends string = string>({
  ids,
  idOf,
  items,
  sourceSelector,
  ghostStripped,
  allows,
  canStart,
  onDrop
}: PointerDragOptions<TId>): PointerDrag<TId> {
  let gap = $state<number>();
  let draggingId = $state<TId>();
  let zoneEl: HTMLElement | undefined;
  let press:
    | {
        x: number;
        y: number;
        id: TId;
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

  /** The gap of the zone nearest to `clientY`, by its items' midpoints. */
  function gapAt(zone: HTMLElement, clientY: number): number {
    const rows = items(zone);
    const index = rows.findIndex((row) => {
      const r = row.getBoundingClientRect();
      return clientY < r.top + r.height / 2;
    });
    return index < 0 ? rows.length : index;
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
    const source = node.closest<HTMLElement>(sourceSelector) ?? node;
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
      for (const attr of ghostStripped) el.removeAttribute(attr);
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
    const visible = visibleGap(ids().indexOf(press.id), raw);
    gap = visible !== undefined && (allows?.(press.id, visible) ?? true) ? visible : undefined;
  }

  function onUp(e: PointerEvent): void {
    if (!press || e.pointerId !== press.pointerId) return;
    const dropped = draggingId;
    const at = gap;
    if (dropped !== undefined) suppressReleaseClick(press.node, true);
    end();
    if (dropped !== undefined && at !== undefined) onDrop(dropped, at);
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
        if (e.button !== 0 || (canStart && !canStart(e, node))) return;
        const id = idOf(node);
        if (id === undefined) return;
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

/**
 * The insertion cue to show for `gap`: none where a drop would leave the order as it is, right above or below the dragged item.
 * @param from - The dragged item's index among the zone's items, or -1 when it is not among them.
 * @param gap - The gap under the pointer.
 * @returns `gap`, or `undefined` when there is no gap or the gap is one of the dragged item's own.
 */
export function visibleGap(from: number, gap: number | undefined): number | undefined {
  if (gap === undefined) return undefined;
  return from >= 0 && (gap === from || gap === from + 1) ? undefined : gap;
}

/**
 * The index an item takes when it is dropped into `gap`.
 * @param from - The dragged item's index among the zone's items.
 * @param gap - The gap it is dropped into.
 */
export function landingIndex(from: number, gap: number): number {
  return gap > from ? gap - 1 : gap;
}

/** Pixels the pointer must travel before a press becomes a drag, so a click or tap still activates the element. */
export const DRAG_THRESHOLD = 6;

/** How far outside the drop zone, in pixels, a release still drops. */
const ZONE_TOLERANCE = 24;
