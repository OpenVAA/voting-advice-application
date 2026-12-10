import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { OrderedSelection } from './orderedSelection.svelte';
import type { Id } from '@openvaa/core';

const ITEMS = ['a', 'b', 'c', 'd'].map((id) => ({ id }));

function setup(options: { ordered?: boolean; removable?: boolean; max?: number } = {}, initial: Array<Id> = []) {
  let value = $state<Array<Id>>(initial);
  const changes: Array<Array<Id>> = [];
  let selection!: OrderedSelection<{ id: Id }>;
  const cleanup = $effect.root(() => {
    selection = new OrderedSelection({
      items: () => ITEMS,
      value: () => value,
      onChange: (v) => {
        changes.push(v);
        value = v;
      },
      options: () => options
    });
  });
  function ids(list: Array<{ id: Id }>) {
    return list.map((i) => i.id);
  }
  return {
    selection,
    changes,
    ids,
    cleanup,
    get value() {
      return value;
    }
  };
}

describe('OrderedSelection', () => {
  it('splits items into pool and selected by value, dropping unknown ids', () => {
    const { selection, ids, cleanup } = setup({ ordered: true }, ['c', 'x', 'a']);
    expect(ids(selection.selected)).toEqual(['c', 'a']);
    expect(ids(selection.pool)).toEqual(['b', 'd']);
    cleanup();
  });

  it("follows the items' order when unordered, whatever the order of value", () => {
    const { selection, ids, cleanup } = setup({}, ['c', 'a']);
    expect(ids(selection.selected)).toEqual(['a', 'c']);
    cleanup();
  });

  it('appends when ordered and sorts by items when not', () => {
    const o = setup({ ordered: true }, ['c']);
    o.selection.add('a');
    flushSync();
    expect(o.value).toEqual(['c', 'a']);
    o.cleanup();
    const u = setup({}, ['c']);
    u.selection.add('a');
    expect(u.value).toEqual(['a', 'c']);
    u.cleanup();
  });

  it('inserts at an index (drop from the pool)', () => {
    const { selection, value, cleanup } = setup({ ordered: true }, ['a', 'b']);
    expect(selection.add('d', 1)).toBe(1);
    expect(value).toBeDefined();
    expect(selection.selected.map((i) => i.id)).toEqual(['a', 'd', 'b']);
    cleanup();
  });

  it('moves, clamping at the ends, and reports no-ops as -1', () => {
    const s = setup({ ordered: true }, ['a', 'b', 'c']);
    expect(s.selection.moveBy('a', -1)).toBe(-1);
    expect(s.selection.moveBy('a', 1)).toBe(1);
    expect(s.value).toEqual(['b', 'a', 'c']);
    expect(s.selection.move('b', 99)).toBe(2);
    expect(s.value).toEqual(['a', 'c', 'b']);
    expect(s.changes).toHaveLength(2);
    s.cleanup();
  });

  it('refuses moves when unordered and removals when not removable', () => {
    const u = setup({}, ['a', 'b']);
    expect(u.selection.moveBy('a', 1)).toBe(-1);
    expect(u.selection.remove('a')).toBe(true);
    u.cleanup();
    const r = setup({ ordered: true, removable: false }, ['a', 'b']);
    expect(r.selection.remove('a')).toBe(false);
    expect(r.changes).toHaveLength(0);
    r.cleanup();
  });

  it('completes when the pool is empty', () => {
    const s = setup({ ordered: true, removable: false });
    expect(s.selection.complete).toBe(false);
    s.selection.addAll();
    expect(s.selection.complete).toBe(true);
    expect(s.value).toEqual(['a', 'b', 'c', 'd']);
    s.cleanup();
  });

  it('refuses an add beyond max, ordered and unordered, also at an index', () => {
    for (const ordered of [true, false]) {
      const s = setup({ ordered, max: 2 }, ['a', 'b']);
      expect(s.selection.add('c')).toBe(-1);
      expect(s.selection.add('c', 0)).toBe(-1);
      expect(s.changes).toHaveLength(0);
      expect(s.value).toEqual(['a', 'b']);
      s.cleanup();
    }
  });

  it('fills addAll only up to max, in pool order', () => {
    const capped = setup({ ordered: true, max: 2 });
    capped.selection.addAll();
    expect(capped.value).toEqual(['a', 'b']);
    expect(capped.changes).toHaveLength(1);
    capped.cleanup();
    const uncapped = setup({ ordered: true });
    uncapped.selection.addAll();
    expect(uncapped.value).toEqual(['a', 'b', 'c', 'd']);
    uncapped.cleanup();
  });

  it('reports full only when max is set and reached', () => {
    const capped = setup({ ordered: true, max: 2 }, ['a']);
    expect(capped.selection.full).toBe(false);
    capped.selection.add('b');
    expect(capped.selection.full).toBe(true);
    capped.cleanup();
    const uncapped = setup({ ordered: true }, ['a', 'b', 'c', 'd']);
    expect(uncapped.selection.complete).toBe(true);
    expect(uncapped.selection.full).toBe(false);
    uncapped.cleanup();
  });

  it('clears every chosen item, also when items are not removable', () => {
    const s = setup({ ordered: true, removable: false }, ['b', 'a']);
    s.selection.clear();
    expect(s.changes).toEqual([[]]);
    expect(s.selection.selected).toHaveLength(0);
    s.cleanup();
    const empty = setup({ ordered: true });
    empty.selection.clear();
    expect(empty.changes).toHaveLength(0);
    empty.cleanup();
  });
});
