import { log } from './spikeLog.svelte';
import type { Id } from '@openvaa/core';
import type { Attachment } from 'svelte/attachments';
import type { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';

/**
 * Drag support for a ranking: items are dragged from the pool or within the ranking and dropped into a gap of the ranking. `gap` is the gap under the pointer (0 = before the first row), for the insertion cue.
 */
export type Sortable = {
  readonly gap: number | undefined;
  readonly draggingId: Id | undefined;
  handle: Attachment<HTMLElement>;
  zone: Attachment<HTMLElement>;
};

type Done = (id: Id, rank: number, from: 'pool' | 'ranking') => void;

/** The gap of the ranking `zone` nearest to `clientY`, by the rows' midpoints. */
function gapAt(zone: HTMLElement, clientY: number): number {
  const rows = [...zone.querySelectorAll<HTMLElement>('[data-ranked-item]')];
  const index = rows.findIndex((row) => {
    const r = row.getBoundingClientRect();
    return clientY < r.top + r.height / 2;
  });
  return index < 0 ? rows.length : index;
}

function drop(selection: OrderedSelection<{ id: Id }>, id: Id, gap: number, done: Done): void {
  const from = selection.indexOf(id);
  if (from < 0) {
    const at = selection.add(id, gap);
    if (at >= 0) done(id, at + 1, 'pool');
  } else {
    const at = selection.move(id, gap > from ? gap - 1 : gap);
    if (at >= 0) done(id, at + 1, 'ranking');
  }
}

/** 042a: native HTML5 drag and drop. */
export function createNativeSortable(selection: OrderedSelection<{ id: Id }>, done: Done): Sortable {
  let gap = $state<number>();
  let draggingId = $state<Id>();
  let zoneEl: HTMLElement | undefined;

  return {
    get gap() {
      return gap;
    },
    get draggingId() {
      return draggingId;
    },
    handle: (node) => {
      const draggable = node.closest<HTMLElement>('[data-ranked-item]') ?? node;
      draggable.draggable = true;
      function start(e: DragEvent) {
        draggingId = node.dataset.itemId;
        e.dataTransfer?.setData('text/plain', String(draggingId));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        log('042a', 'dragstart', String(draggingId));
      }
      function end() {
        draggingId = undefined;
        gap = undefined;
      }
      draggable.addEventListener('dragstart', start);
      draggable.addEventListener('dragend', end);
      return () => {
        draggable.removeEventListener('dragstart', start);
        draggable.removeEventListener('dragend', end);
      };
    },
    zone: (node) => {
      zoneEl = node;
      function over(e: DragEvent) {
        e.preventDefault();
        gap = visibleGap(selection, draggingId, gapAt(node, e.clientY));
      }
      function leave(e: DragEvent) {
        if (!node.contains(e.relatedTarget as Node)) gap = undefined;
      }
      function onDrop(e: DragEvent) {
        e.preventDefault();
        const id = draggingId ?? e.dataTransfer?.getData('text/plain');
        if (id != null && zoneEl && gap !== undefined) drop(selection, id, gapAt(zoneEl, e.clientY), done);
        log('042a', 'drop', `${id} @ gap ${gap}`);
        gap = undefined;
      }
      node.addEventListener('dragover', over);
      node.addEventListener('dragleave', leave);
      node.addEventListener('drop', onDrop);
      return () => {
        node.removeEventListener('dragover', over);
        node.removeEventListener('dragleave', leave);
        node.removeEventListener('drop', onDrop);
      };
    }
  };
}

/** Pixels the pointer must travel before a press becomes a drag, so a click or tap still activates the button. */
const DRAG_THRESHOLD = 6;

/** The insertion cue to show for `gap`: none where dropping would leave the ranking as it is, i.e. right above or below the dragged row itself. */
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
 * 042b: pointer events and a floating ghost. Works for mouse, pen and touch alike.
 *
 * One press is tracked at a time, whichever handle it began on, and its moves and release are heard on `window`, so a pointer that leaves the handle, the list or the window cannot leave a drag half-ended. Escape, a window blur or a move with no button held cancels it.
 */
export function createPointerSortable(selection: OrderedSelection<{ id: Id }>, done: Done): Sortable {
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
  /** The handle whose next click is swallowed, because it is the click that ends a drag. */
  let suppressClickOn: HTMLElement | undefined;

  function overZone(x: number, y: number) {
    const r = zoneEl?.getBoundingClientRect();
    return !!r && x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 24 && y <= r.bottom + 24;
  }

  function begin(e: PointerEvent): void {
    if (!press) return;
    const { node } = press;
    draggingId = press.id;
    try {
      node.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; the window listeners still end the press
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
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    for (const attr of ['data-ranked-item', 'data-pool-item', 'data-item-id', 'data-index'])
      ghost.removeAttribute(attr);
    ghost.dataset.dragGhost = '';
    document.body.append(ghost);
    press.ghost = ghost;
    press.dx = press.x - r.left;
    press.dy = press.y - r.top;
    log('042b', 'dragstart', `${press.id} (${e.pointerType})`);
  }

  function onMove(e: PointerEvent): void {
    if (!press || e.pointerId !== press.pointerId) return;
    // A mouse released outside the window sends no pointerup
    if (e.pointerType === 'mouse' && e.buttons === 0) return end('no button held');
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
    if (draggingId) {
      suppressClickOn = press.node;
      if (gap !== undefined) drop(selection, draggingId, gap, done);
      log('042b', 'drop', `${draggingId} @ gap ${gap}`);
    }
    end();
  }

  function onCancel() {
    return end('cancel');
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !press) return;
    if (draggingId) suppressClickOn = press.node;
    end('escape');
  }
  /** No text selection or native drag while a press is tracked: either would steal the pointer. */
  function prevent(e: Event) {
    return e.preventDefault();
  }

  function end(reason?: string): void {
    if (!press) return;
    if (reason && draggingId) log('042b', 'drag-cancel', `${draggingId}: ${reason}`);
    press.ghost?.remove();
    press = undefined;
    draggingId = undefined;
    gap = undefined;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', onCancel);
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
      return () => (zoneEl = undefined);
    },
    handle: (node) => {
      function down(e: PointerEvent) {
        if (e.button !== 0) return;
        // On touch only the ranked rows' handles drag; a swipe on a pool item must scroll the page, and a tap adds it
        if (e.pointerType === 'touch' && !node.closest('[data-ranked-item]')) return;
        end('new press');
        suppressClickOn = undefined;
        press = { x: e.clientX, y: e.clientY, id: node.dataset.itemId!, pointerId: e.pointerId, node, dx: 0, dy: 0 };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('keydown', onKey);
        window.addEventListener('blur', onCancel);
        document.addEventListener('selectstart', prevent);
        document.addEventListener('dragstart', prevent);
      }
      function click(e: MouseEvent) {
        if (suppressClickOn !== node) return;
        suppressClickOn = undefined;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
      node.addEventListener('pointerdown', down);
      node.addEventListener('click', click, { capture: true });
      return () => {
        if (press?.node === node) end('handle removed');
        node.removeEventListener('pointerdown', down);
        node.removeEventListener('click', click, { capture: true });
      };
    }
  };
}
