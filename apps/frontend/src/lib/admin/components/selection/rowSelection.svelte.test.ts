import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { createRowSelection } from './rowSelection.svelte.ts';
import type { RowSelection } from './rowSelection.svelte.ts';

type Row = { id: string; locked?: boolean };

let destroy: (() => void) | undefined;
afterEach(() => destroy?.());

function setup(): { state: { rows: Array<Row>; query: string }; selection: RowSelection<Row> } {
  const state = $state({ rows: [{ id: 'a' }, { id: 'b' }, { id: 'c', locked: true }] as Array<Row>, query: 'page=1' });
  let selection!: RowSelection<Row>;
  destroy = $effect.root(() => {
    selection = createRowSelection<Row>({
      rows: () => state.rows,
      rowId: ({ id }) => id,
      queryKey: () => state.query,
      label: ({ id }) => id,
      selectAllLabel: () => 'all',
      isSelectable: ({ locked }) => !locked
    });
    $effect(() => void selection.rows.length);
  });
  flushSync();
  return { state, selection };
}

function idsOf(selection: RowSelection<Row>): Array<string> {
  return selection.rows.map(({ id }) => id);
}

describe('createRowSelection', () => {
  it('holds the rows the table selects, in the order they are shown, without one that may not be selected', () => {
    const { selection } = setup();
    selection.table.onChange(new Set(['c', 'b', 'a']));
    flushSync();
    expect(idsOf(selection)).toEqual(['a', 'b']);
    selection.clear();
    expect(idsOf(selection)).toEqual([]);
    selection.selectPage();
    expect([...selection.ids]).toEqual(['a', 'b']);
  });

  it('keeps the selection when the rows are read again, without a row that has left', () => {
    const { state, selection } = setup();
    selection.table.onChange(new Set(['a', 'b']));
    state.rows = [{ id: 'b' }];
    flushSync();
    expect(idsOf(selection)).toEqual(['b']);
  });

  it('drops the selection when the query changes', () => {
    const { state, selection } = setup();
    selection.table.onChange(new Set(['a']));
    state.query = 'page=2';
    flushSync();
    expect(selection.ids.size).toBe(0);
    state.query = 'page=1';
    flushSync();
    expect(idsOf(selection)).toEqual([]);
  });
});
