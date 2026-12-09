import { log } from './spikeLog.svelte';
import type { Id } from '@openvaa/core';
import type { Attachment } from 'svelte/attachments';
import type { OrderedSelection } from './orderedSelection.svelte';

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
    get gap() { return gap; },
    get draggingId() { return draggingId; },
    handle: (node) => {
      const draggable = node.closest<HTMLElement>('[data-ranked-item]') ?? node;
      draggable.draggable = true;
      const start = (e: DragEvent) => {
        draggingId = node.dataset.itemId;
        e.dataTransfer?.setData('text/plain', String(draggingId));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        log('042a', 'dragstart', String(draggingId));
      };
      const end = () => { draggingId = undefined; gap = undefined; };
      draggable.addEventListener('dragstart', start);
      draggable.addEventListener('dragend', end);
      return () => {
        draggable.removeEventListener('dragstart', start);
        draggable.removeEventListener('dragend', end);
      };
    },
    zone: (node) => {
      zoneEl = node;
      const over = (e: DragEvent) => { e.preventDefault(); gap = gapAt(node, e.clientY); };
      const leave = (e: DragEvent) => { if (!node.contains(e.relatedTarget as Node)) gap = undefined; };
      const onDrop = (e: DragEvent) => {
        e.preventDefault();
        const id = draggingId ?? e.dataTransfer?.getData('text/plain');
        if (id != null && zoneEl) drop(selection, id, gapAt(zoneEl, e.clientY), done);
        log('042a', 'drop', `${id} @ gap ${gap}`);
        gap = undefined;
      };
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

/** 042b: pointer events with pointer capture and a floating ghost. Works for mouse, pen and touch alike. */
export function createPointerSortable(selection: OrderedSelection<{ id: Id }>, done: Done): Sortable {
  let gap = $state<number>();
  let draggingId = $state<Id>();
  let zoneEl: HTMLElement | undefined;

  return {
    get gap() { return gap; },
    get draggingId() { return draggingId; },
    zone: (node) => {
      zoneEl = node;
      return () => (zoneEl = undefined);
    },
    handle: (node) => {
      let start: { x: number; y: number; id: Id; pointerId: number } | undefined;
      let ghost: HTMLElement | undefined;
      /** Set when a drag ended, to swallow the click that follows the pointerup. */
      let suppressClick = false;

      const overZone = (x: number, y: number) => {
        const r = zoneEl?.getBoundingClientRect();
        return !!r && x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 24 && y <= r.bottom + 24;
      };

      const down = (e: PointerEvent) => {
        if (e.button !== 0) return;
        // On touch only the ranked rows' handles drag; a swipe on a pool item must scroll the page, and a tap adds it
        if (e.pointerType === 'touch' && !node.closest('[data-ranked-item]')) return;
        start = { x: e.clientX, y: e.clientY, id: node.dataset.itemId!, pointerId: e.pointerId };
      };
      const move = (e: PointerEvent) => {
        if (!start || e.pointerId !== start.pointerId) return;
        if (!draggingId) {
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return;
          draggingId = start.id;
          node.setPointerCapture(e.pointerId);
          const source = node.closest<HTMLElement>('[data-ranked-item]') ?? node;
          const r = source.getBoundingClientRect();
          ghost = source.cloneNode(true) as HTMLElement;
          Object.assign(ghost.style, {
            position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`,
            pointerEvents: 'none', opacity: '0.85', zIndex: '1000', boxShadow: '0 4px 12px rgb(0 0 0 / .25)'
          });
          ghost.setAttribute('aria-hidden', 'true');
          ghost.removeAttribute('id');
          document.body.append(ghost);
          (ghost as HTMLElement & { _dx: number; _dy: number })._dx = start.x - r.left;
          (ghost as HTMLElement & { _dx: number; _dy: number })._dy = start.y - r.top;
          log('042b', 'dragstart', `${start.id} (${e.pointerType})`);
        }
        const g = ghost as HTMLElement & { _dx: number; _dy: number };
        g.style.left = `${e.clientX - g._dx}px`;
        g.style.top = `${e.clientY - g._dy}px`;
        gap = zoneEl && overZone(e.clientX, e.clientY) ? gapAt(zoneEl, e.clientY) : undefined;
      };
      const up = (e: PointerEvent) => {
        if (!start || e.pointerId !== start.pointerId) return;
        if (draggingId) {
          suppressClick = true;
          if (gap !== undefined) drop(selection, draggingId, gap, done);
          log('042b', 'drop', `${draggingId} @ gap ${gap}`);
        }
        cancel();
      };
      const cancel = () => {
        ghost?.remove();
        ghost = undefined;
        start = undefined;
        draggingId = undefined;
        gap = undefined;
      };
      const click = (e: MouseEvent) => {
        if (!suppressClick) return;
        suppressClick = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      };
      node.addEventListener('pointerdown', down);
      node.addEventListener('pointermove', move);
      node.addEventListener('pointerup', up);
      node.addEventListener('pointercancel', cancel);
      node.addEventListener('lostpointercapture', cancel);
      node.addEventListener('click', click, { capture: true });
      return () => {
        cancel();
        node.removeEventListener('pointerdown', down);
        node.removeEventListener('pointermove', move);
        node.removeEventListener('pointerup', up);
        node.removeEventListener('pointercancel', cancel);
        node.removeEventListener('lostpointercapture', cancel);
        node.removeEventListener('click', click, { capture: true });
      };
    }
  };
}
