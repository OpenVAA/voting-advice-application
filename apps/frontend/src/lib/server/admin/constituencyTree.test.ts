/**
 * The Constituencies page's load and the move of constituencies, over a fake writer.
 */
import { describe, expect, it, vi } from 'vitest';
import { loadConstituencyTree, moveConstituencies } from './constituencyTree';

const ADMITTED = { admitted: true, permissions: null };
const ROWS: Record<string, Array<Record<string, unknown>>> = {
  constituencies: [
    { id: 'north', updated_at: 'v1', name: { en: 'North' }, short_name: { en: 'N' }, parent_id: null },
    { id: 'town', updated_at: 'v2', name: { en: 'Town' }, short_name: null, parent_id: 'north' }
  ],
  constituency_groups: [
    { id: 'regions', name: { en: 'Regions' }, constituency_ids: ['north'] },
    { id: 'towns', name: { en: 'Towns' }, constituency_ids: ['town'] }
  ],
  elections: [{ id: 'e', name: { en: 'General' }, constituency_group_ids: ['regions'] }]
};

function writerOf({ failing, outcomes = [] }: { failing?: string; outcomes?: Array<string> } = {}) {
  const queue = [...outcomes];
  return {
    listCollectionRows: vi.fn(async (collection: string) =>
      collection === failing ? { type: 'failure' } : { type: 'success', rows: ROWS[collection] }
    ),
    saveCollectionRow: vi.fn(async () => ({ type: queue.shift() ?? 'saved' }))
  } as unknown as Parameters<typeof loadConstituencyTree>[0];
}

describe('loadConstituencyTree', () => {
  it('lists the smaller constituencies in the band of their larger ones, in the words of the locale', async () => {
    const { tree, error } = await loadConstituencyTree(writerOf(), ADMITTED);
    expect(error).toBe(false);
    expect(tree?.bands).toHaveLength(1);
    expect(tree?.bands[0]).toMatchObject({ elections: ['General'], counts: [1, 1] });
    expect(
      tree?.rows.map(({ id, name, shortName, version, parentId }) => [id, name, shortName, version, parentId])
    ).toEqual([
      ['north', 'North', 'N', 'v1', null],
      ['town', 'Town', '', 'v2', 'north']
    ]);
  });

  it('reads nothing for one not admitted, refuses one without the permission, and says when a read failed', async () => {
    const writer = writerOf();
    expect(await loadConstituencyTree(writer, { admitted: false })).toEqual({ tree: null, error: false });
    await expect(loadConstituencyTree(writer, { admitted: true, permissions: [] })).rejects.toMatchObject({
      status: 403
    });
    expect(writer.listCollectionRows).not.toHaveBeenCalled();
    expect(await loadConstituencyTree(writerOf({ failing: 'elections' }), ADMITTED)).toEqual({
      tree: null,
      error: true
    });
  });
});

describe('moveConstituencies', () => {
  const rows = [
    { id: 'a', expectedVersion: 'v1' },
    { id: 'b', expectedVersion: 'v2' }
  ];

  it('moves each row while it holds the version it was read with', async () => {
    const writer = writerOf();
    expect(await moveConstituencies(writer, rows, 'north')).toEqual({ type: 'moved', moved: 2 });
    expect(writer.saveCollectionRow).toHaveBeenNthCalledWith(2, 'constituencies', 'b', { parent_id: 'north' }, 'v2');
  });

  it.each([
    ['changed', 409],
    ['cycle', 422],
    ['nominations', 422]
  ])('stops at a refusal and counts what was moved before it: %s', async (reason, status) => {
    const writer = writerOf({ outcomes: ['saved', reason] });
    expect(await moveConstituencies(writer, rows, 'north')).toMatchObject({
      status,
      data: { type: 'moveRefused', reason, moved: 1 }
    });
  });

  it('answers 403 when the database forbids it', async () => {
    expect(await moveConstituencies(writerOf({ outcomes: ['forbidden'] }), rows, 'north')).toMatchObject({
      status: 403
    });
  });
});
