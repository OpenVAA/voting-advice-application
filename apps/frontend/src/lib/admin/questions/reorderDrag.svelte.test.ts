/**
 * `createZoneSortable` in jsdom: one zone of rows with stubbed rectangles, each with a handle, driven by synthetic pointer events.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createZoneSortable } from './reorderDrag.svelte';

const ROW_HEIGHT = 32;
const ROW_STEP = 40;

type Fixture = {
  sortable: ReturnType<typeof createZoneSortable>;
  onDrop: ReturnType<typeof vi.fn>;
  /** A row's handle, by id. */
  handle: (id: string) => HTMLElement;
  /** A row's body outside its handle, by id. */
  body: (id: string) => HTMLElement;
  readonly value: Array<string>;
  setDisabled: (value: boolean) => void;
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

/** A zone of `ids` with rows 40 px apart from y = 0, each row holding a handle and a body. */
function setup(ids: Array<string>): Fixture {
  let value = $state<Array<string>>([...ids]);
  let disabled = false;
  const onDrop = vi.fn();
  let sortable!: ReturnType<typeof createZoneSortable>;
  const cleanupRoot = $effect.root(() => {
    sortable = createZoneSortable({
      ids: () => value,
      move: (id, toIndex) => {
        const next = value.filter((v) => v !== id);
        next.splice(toIndex, 0, id);
        value = next;
      },
      onDrop,
      disabled: () => disabled
    });
  });

  const zone = document.createElement('div');
  zone.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: ids.length * ROW_STEP });
  container.append(zone);
  const detach: Array<() => void> = [];
  const handles = new Map<string, HTMLElement>();
  const bodies = new Map<string, HTMLElement>();
  ids.forEach((id, index) => {
    const row = document.createElement('div');
    row.dataset.reorderItem = '';
    row.dataset.testid = 'row';
    row.id = `row-${id}`;
    row.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: index * ROW_STEP, width: 200, height: ROW_HEIGHT });
    const handle = document.createElement('span');
    const body = document.createElement('span');
    const button = document.createElement('button');
    button.dataset.move = 'up';
    button.dataset.index = String(index);
    button.dataset.zone = 'categories';
    row.append(handle, body, button);
    zone.append(row);
    handles.set(id, handle);
    bodies.set(id, body);
    detach.push(sortable.handle(id)(handle) as () => void);
  });
  detach.push(sortable.zone()(zone) as () => void);

  teardown.push(() => {
    window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }));
    detach.forEach((fn) => fn?.());
    cleanupRoot();
  });
  return {
    sortable,
    onDrop,
    handle: (id) => handles.get(id)!,
    body: (id) => bodies.get(id)!,
    get value() {
      return value;
    },
    setDisabled: (v) => (disabled = v)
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

describe('createZoneSortable', () => {
  it('starts nothing on a press outside the handle', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.body('c'), 90);
    move(5);
    expect(f.sortable.draggingId).toBeUndefined();
    expect(ghosts()).toBe(0);
    up(5);
    expect(f.value).toEqual(['a', 'b', 'c']);
  });

  it('keeps a press that moves less than the threshold from dragging', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('b'), 50);
    move(53);
    expect(f.sortable.draggingId).toBeUndefined();
    up(53);
    expect(f.onDrop).not.toHaveBeenCalled();
  });

  it('drags past the threshold, shows the gap and drops there', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('c'), 90);
    move(70);
    expect(f.sortable.draggingId).toBe('c');
    expect(ghosts()).toBe(1);
    // The dragged row's own gaps show no cue
    expect(f.sortable.gap).toBeUndefined();
    move(45);
    expect(f.sortable.gap).toBe(1);
    move(5);
    expect(f.sortable.gap).toBe(0);
    up(5);
    expect(f.value).toEqual(['c', 'a', 'b']);
    expect(f.onDrop).toHaveBeenCalledWith('c', 0);
    expect(f.sortable.draggingId).toBeUndefined();
    expect(ghosts()).toBe(0);
  });

  it('moves a row down to the index before the gap it is dropped into', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('a'), 10);
    move(115);
    expect(f.sortable.gap).toBe(3);
    up(115);
    expect(f.value).toEqual(['b', 'c', 'a']);
    expect(f.onDrop).toHaveBeenCalledWith('a', 2);
  });

  it('drags from the handle on touch', () => {
    const f = setup(['a', 'b']);
    down(f.handle('b'), 50, 'touch');
    move(5, { pointerType: 'touch' });
    expect(f.sortable.draggingId).toBe('b');
    up(5, { pointerType: 'touch' });
    expect(f.value).toEqual(['b', 'a']);
  });

  it.each([
    ['Escape', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
    ['a window blur', () => window.dispatchEvent(new Event('blur'))]
  ])('cancels a drag on %s without a move', (_, cancel) => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('c'), 90);
    move(5);
    expect(f.sortable.gap).toBe(0);
    cancel();
    expect(f.sortable.draggingId).toBeUndefined();
    expect(f.sortable.gap).toBeUndefined();
    expect(ghosts()).toBe(0);
    up(5);
    expect(f.onDrop).not.toHaveBeenCalled();
    expect(f.value).toEqual(['a', 'b', 'c']);
  });

  it('drops nothing on a release more than 24 px outside the zone, and drops within it', () => {
    const f = setup(['a', 'b', 'c']);
    down(f.handle('a'), 10);
    move(100, { x: 230 });
    expect(f.sortable.gap).toBeUndefined();
    up(100, { x: 230 });
    expect(f.onDrop).not.toHaveBeenCalled();
    expect(f.value).toEqual(['a', 'b', 'c']);
    expect(f.sortable.draggingId).toBeUndefined();
    down(f.handle('a'), 10);
    move(100, { x: 220 });
    expect(f.sortable.gap).toBe(3);
    up(100, { x: 220 });
    expect(f.value).toEqual(['b', 'c', 'a']);
  });

  it('consumes the Escape that cancels a drag, so a host does not also close', () => {
    const f = setup(['a', 'b', 'c']);
    const hostKey = vi.fn();
    container.addEventListener('keydown', hostKey);
    down(f.handle('c'), 90);
    move(5);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    f.handle('a').dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(hostKey).not.toHaveBeenCalled();
  });

  it('removes every window and document listener it added once the drag ends', () => {
    const windowAdd = vi.spyOn(window, 'addEventListener');
    const windowRemove = vi.spyOn(window, 'removeEventListener');
    const documentAdd = vi.spyOn(document, 'addEventListener');
    const documentRemove = vi.spyOn(document, 'removeEventListener');
    try {
      const f = setup(['a', 'b', 'c']);
      for (const finish of [() => up(5), () => window.dispatchEvent(new Event('blur'))]) {
        windowAdd.mockClear();
        windowRemove.mockClear();
        documentAdd.mockClear();
        documentRemove.mockClear();
        down(f.handle('c'), 90);
        move(5);
        finish();
        // The `pointerup` that expires the click suppression is added `once` and removed by the browser
        const added = windowAdd.mock.calls.filter(([, , options]) => !(options as AddEventListenerOptions)?.once);
        expect(added.length).toBeGreaterThan(0);
        expect(windowRemove).toHaveBeenCalledTimes(added.length);
        expect(documentRemove).toHaveBeenCalledTimes(documentAdd.mock.calls.length);
      }
      f.onDrop.mockClear();
      move(50);
      up(50);
      expect(f.onDrop).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('ignores a press while disabled', () => {
    const f = setup(['a', 'b']);
    f.setDisabled(true);
    down(f.handle('b'), 50);
    move(5);
    expect(f.sortable.draggingId).toBeUndefined();
    up(5);
    expect(f.value).toEqual(['a', 'b']);
    f.setDisabled(false);
    down(f.handle('b'), 50);
    move(5);
    expect(f.sortable.draggingId).toBe('b');
    up(5);
  });

  it('swallows the pointer click that ends a drag, never a keyboard one', () => {
    const f = setup(['a', 'b']);
    const onClick = vi.fn();
    f.handle('b').addEventListener('click', onClick);
    down(f.handle('b'), 50);
    move(5);
    up(5);
    f.handle('b').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    expect(onClick).not.toHaveBeenCalled();
    f.handle('b').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('gives the ghost inert and aria-hidden and strips its ids and data hooks', () => {
    const f = setup(['a', 'b']);
    down(f.handle('b'), 50);
    move(5);
    const ghost = document.querySelector<HTMLElement>('[data-drag-ghost]')!;
    expect(ghost.inert).toBe(true);
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    for (const el of [ghost, ...ghost.querySelectorAll('*')]) {
      for (const attr of ['id', 'data-reorder-item', 'data-testid', 'data-move', 'data-index', 'data-zone']) {
        expect(el.hasAttribute(attr)).toBe(false);
      }
    }
    up(5);
  });

  it('counts only its own zone’s rows, not those of a zone nested inside a row', () => {
    const f = setup(['a', 'b']);
    const nested = document.createElement('div');
    nested.dataset.reorderZone = '';
    const inner = document.createElement('div');
    inner.dataset.reorderItem = '';
    inner.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 10 });
    nested.append(inner);
    f.body('a').append(nested);
    down(f.handle('a'), 10);
    move(75);
    expect(f.sortable.gap).toBe(2);
    up(75);
    expect(f.value).toEqual(['b', 'a']);
  });
});
