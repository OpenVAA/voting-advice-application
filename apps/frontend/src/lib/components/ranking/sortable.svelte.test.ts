/**
 * `createPointerSortable` in jsdom: rows and a zone with stubbed rectangles, driven by synthetic pointer events.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';
import { createPointerSortable, visibleGap } from './sortable.svelte';
import type { Id } from '@openvaa/core';

const ITEMS = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
const ROW_HEIGHT = 32;
const ROW_STEP = 40;

type Fixture = {
  selection: OrderedSelection<{ id: Id }>;
  sortable: ReturnType<typeof createPointerSortable>;
  done: ReturnType<typeof vi.fn>;
  /** A ranked row's handle, by choice id. */
  handle: (id: Id) => HTMLElement;
  /** A pool element, by choice id. */
  poolItem: (id: Id) => HTMLElement;
  readonly value: Array<Id>;
};

let teardown: Array<() => void> = [];
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  teardown.forEach((fn) => fn());
  teardown = [];
  container.remove();
  expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0);
});

/** A ranking of `ranked` with rows 40 px apart from y = 0, the zone around them, and a pool element for each other item below it. */
function setup(ranked: Array<Id>): Fixture {
  let value = $state<Array<Id>>([...ranked]);
  const done = vi.fn();
  let selection!: OrderedSelection<{ id: Id }>;
  let sortable!: ReturnType<typeof createPointerSortable>;
  const cleanupRoot = $effect.root(() => {
    selection = new OrderedSelection({
      items: () => ITEMS,
      value: () => value,
      onChange: (v) => (value = v),
      options: () => ({ ordered: true })
    });
    sortable = createPointerSortable(selection, done);
  });

  const zone = document.createElement('div');
  zone.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: ranked.length * ROW_STEP });
  container.append(zone);
  const detach: Array<() => void> = [];
  const handles = new Map<Id, HTMLElement>();
  ranked.forEach((id, index) => {
    const row = document.createElement('div');
    row.dataset.rankedItem = '';
    row.dataset.dragSource = '';
    row.dataset.itemId = String(id);
    row.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: index * ROW_STEP, width: 200, height: ROW_HEIGHT });
    const handle = document.createElement('span');
    handle.dataset.itemId = String(id);
    row.append(handle);
    zone.append(row);
    handles.set(id, handle);
    detach.push(sortable.handle(handle) as () => void);
  });
  const pool = new Map<Id, HTMLElement>();
  ITEMS.filter((item) => !ranked.includes(item.id)).forEach((item, index) => {
    const button = document.createElement('button');
    button.dataset.poolItem = '';
    button.dataset.dragSource = '';
    button.dataset.itemId = String(item.id);
    button.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 300 + index * ROW_STEP, width: 200, height: 32 });
    container.append(button);
    pool.set(item.id, button);
    detach.push(sortable.handle(button) as () => void);
  });
  detach.push(sortable.zone(zone) as () => void);

  teardown.push(() => {
    window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }));
    detach.forEach((fn) => fn?.());
    cleanupRoot();
  });
  return {
    selection,
    sortable,
    done,
    handle: (id) => handles.get(id)!,
    poolItem: (id) => pool.get(id)!,
    get value() {
      return value;
    }
  };
}

function down(node: HTMLElement, y: number, pointerType = 'mouse'): void {
  node.dispatchEvent(
    new PointerEvent('pointerdown', {
      pointerId: 1,
      pointerType,
      button: 0,
      buttons: 1,
      clientX: 10,
      clientY: y,
      bubbles: true
    })
  );
}
function move(y: number, { pointerType = 'mouse', buttons = 1, x = 10 } = {}): void {
  window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType, buttons, clientX: x, clientY: y }));
}
function up(y: number, { pointerType = 'mouse', x = 10 } = {}): void {
  window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType, clientX: x, clientY: y }));
}
function ghosts(): number {
  return document.querySelectorAll('[data-drag-ghost]').length;
}
/** A click from a pointer, whose `detail` counts the presses; a keyboard activation's click has `detail` 0. */
function pointerClick(node: HTMLElement): void {
  node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
}
/** The click of Enter or Space on a button. */
function keyboardClick(node: HTMLElement): void {
  node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
}

describe('createPointerSortable', () => {
  it('keeps a press that moves less than the threshold a click', () => {
    const f = setup(['a', 'b', 'c']);
    const onClick = vi.fn();
    f.handle('b').addEventListener('click', onClick);
    down(f.handle('b'), 50);
    move(53);
    expect(f.sortable.draggingId).toBeUndefined();
    up(53);
    f.handle('b').click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(f.done).not.toHaveBeenCalled();
  });

  it('drags past the threshold, follows the rows’ midpoints, drops into the gap and swallows the next click once', () => {
    const f = setup(['a', 'b', 'c']);
    const onClick = vi.fn();
    f.handle('c').addEventListener('click', onClick);
    down(f.handle('c'), 90);
    move(70);
    expect(f.sortable.draggingId).toBe('c');
    expect(ghosts()).toBe(1);
    // Over row b's upper half: gap 1
    move(45);
    expect(f.sortable.gap).toBe(1);
    move(5);
    expect(f.sortable.gap).toBe(0);
    up(5);
    expect(f.done).toHaveBeenCalledWith('c', 1, 'ranking');
    expect(f.value).toEqual(['c', 'a', 'b']);
    expect(ghosts()).toBe(0);
    pointerClick(f.handle('c'));
    expect(onClick).not.toHaveBeenCalled();
    pointerClick(f.handle('c'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('never swallows a keyboard activation after a drag', () => {
    const f = setup(['a', 'b']);
    const onClick = vi.fn();
    f.poolItem('d').addEventListener('click', onClick);
    // A pool row dragged and released far outside the list, with no click after the release
    down(f.poolItem('d'), 340);
    move(100, { x: 260 });
    up(100, { x: 260 });
    expect(f.done).not.toHaveBeenCalled();
    keyboardClick(f.poolItem('d'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('lets a later pointer click through when the drag’s release sent no click', async () => {
    const f = setup(['a', 'b']);
    const onClick = vi.fn();
    f.poolItem('d').addEventListener('click', onClick);
    down(f.poolItem('d'), 340);
    move(100, { x: 260 });
    up(100, { x: 260 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    pointerClick(f.poolItem('d'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('swallows the click of the release that follows an Escape during a drag', async () => {
    const f = setup(['a', 'b']);
    const onClick = vi.fn();
    f.poolItem('d').addEventListener('click', onClick);
    down(f.poolItem('d'), 340);
    move(30);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    up(30);
    pointerClick(f.poolItem('d'));
    expect(onClick).not.toHaveBeenCalled();
    expect(f.value).toEqual(['a', 'b']);
  });

  it('adds a pool element at the gap it is dropped into', () => {
    const f = setup(['a', 'b']);
    down(f.poolItem('d'), 340);
    move(30);
    expect(f.sortable.gap).toBe(1);
    up(30);
    expect(f.done).toHaveBeenCalledWith('d', 2, 'pool');
    expect(f.value).toEqual(['a', 'd', 'b']);
  });

  it.each([
    ['Escape', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
    ['a window blur', () => window.dispatchEvent(new Event('blur'))],
    ['a mouse move with no button held', () => move(10, { buttons: 0 })],
    ['a new press', (f: Fixture) => down(f.handle('a'), 10)]
  ])('cancels a drag on %s without a drop', (_, cancel) => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('c'), 90);
    move(5);
    expect(f.sortable.gap).toBe(0);
    cancel(f);
    expect(f.sortable.draggingId).toBeUndefined();
    expect(f.sortable.gap).toBeUndefined();
    expect(ghosts()).toBe(0);
    up(5);
    expect(f.done).not.toHaveBeenCalled();
    expect(f.value).toEqual(['a', 'b', 'c']);
  });

  it('drops nothing on a release more than 24 px outside the zone', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('a'), 10);
    move(100, { x: 230 });
    expect(f.sortable.gap).toBeUndefined();
    up(100, { x: 230 });
    expect(f.done).not.toHaveBeenCalled();
    expect(ghosts()).toBe(0);
  });

  it('drops at a gap 24 px outside the zone', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('a'), 10);
    move(100, { x: 220 });
    expect(f.sortable.gap).toBe(3);
    up(100, { x: 220 });
    expect(f.value).toEqual(['b', 'c', 'a']);
  });

  it('leaves no window listener after a drag ends', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('c'), 90);
    move(5);
    up(5);
    f.done.mockClear();
    move(50);
    up(50);
    expect(f.sortable.draggingId).toBeUndefined();
    expect(f.sortable.gap).toBeUndefined();
    expect(f.done).not.toHaveBeenCalled();
    expect(ghosts()).toBe(0);
  });

  it('starts nothing on a touch press outside a ranked row, and drags a ranked row’s handle on touch', () => {
    const f = setup(['a', 'b']);
    down(f.poolItem('c'), 300, 'touch');
    move(10, { pointerType: 'touch' });
    expect(f.sortable.draggingId).toBeUndefined();
    expect(ghosts()).toBe(0);
    up(10, { pointerType: 'touch' });
    down(f.handle('b'), 50, 'touch');
    move(5, { pointerType: 'touch' });
    expect(f.sortable.draggingId).toBe('b');
    up(5, { pointerType: 'touch' });
    expect(f.value).toEqual(['b', 'a']);
  });

  it('consumes the Escape that cancels a drag, so a host such as a dialog does not also close', () => {
    const f = setup(['a', 'b', 'c']);
    const hostKey = vi.fn();
    container.addEventListener('keydown', hostKey);
    down(f.handle('c'), 90);
    move(5);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    f.handle('a').dispatchEvent(escape);
    expect(f.sortable.draggingId).toBeUndefined();
    expect(escape.defaultPrevented).toBe(true);
    expect(hostKey).not.toHaveBeenCalled();
    // With no drag, Escape is left to the host
    f.handle('a').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(hostKey).toHaveBeenCalledTimes(1);
  });

  it('puts the ghost inside the dialog that holds the list, so it is painted above the dialog', () => {
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    dialog.append(container);
    const f = setup(['a', 'b']);
    down(f.handle('b'), 50);
    move(5);
    expect(document.querySelector('[data-drag-ghost]')?.parentElement).toBe(dialog);
    up(5);
    document.body.append(container);
    dialog.remove();
  });

  it('strips the ghost of the row’s ids and data hooks', () => {
    const f = setup(['a', 'b']);
    down(f.handle('b'), 50);
    move(5);
    const ghost = document.querySelector<HTMLElement>('[data-drag-ghost]');
    expect(ghost?.hasAttribute('data-ranked-item')).toBe(false);
    expect(ghost?.querySelector('[data-item-id]')).toBeNull();
    expect(ghost?.getAttribute('aria-hidden')).toBe('true');
    up(5);
  });
});

describe('visibleGap', () => {
  it('hides the dragged row’s own two gaps and returns any other unchanged', () => {
    const f = setup(['a', 'b', 'c']);
    expect(visibleGap(f.selection, 'b', 1)).toBeUndefined();
    expect(visibleGap(f.selection, 'b', 2)).toBeUndefined();
    expect(visibleGap(f.selection, 'b', 0)).toBe(0);
    expect(visibleGap(f.selection, 'b', 3)).toBe(3);
  });

  it('returns every gap for a pool item, and none without a drag', () => {
    const f = setup(['a', 'b', 'c']);
    for (const gap of [0, 1, 2, 3]) expect(visibleGap(f.selection, 'd', gap)).toBe(gap);
    expect(visibleGap(f.selection, undefined, 1)).toBeUndefined();
    expect(visibleGap(f.selection, 'd', undefined)).toBeUndefined();
  });
});
