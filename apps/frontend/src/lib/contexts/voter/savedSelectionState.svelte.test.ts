/**
 * `savedSelectionState`: what is read back when the project or the stored value has changed, and when it writes.
 */

import { DataRoot } from '@openvaa/data';
import { describe, expect, it, vi } from 'vitest';
import { savedSelectionState } from './savedSelectionState.svelte';
import type { SelectionIds } from './savedSelectionState.type';

const dataRoot = new DataRoot();
dataRoot.provideElectionData([
  { id: 'e1', name: 'Election 1', constituencyGroupIds: ['g1'] },
  { id: 'e2', name: 'Election 2', constituencyGroupIds: ['g1'] }
]);
dataRoot.provideConstituencyData({
  groups: [{ id: 'g1', constituencyIds: ['c1', 'c2'] }],
  constituencies: [
    { id: 'c1', name: 'Constituency 1' },
    { id: 'c2', name: 'Constituency 2' }
  ]
});

function setup(stored: unknown = null) {
  let current = $state.raw(stored as SelectionIds | null);
  const set = vi.fn((value: SelectionIds | null) => (current = value));
  const store = {
    get current() {
      return current;
    },
    set,
    update: vi.fn(),
    clear: vi.fn()
  };
  return { set, state: savedSelectionState({ dataRoot: () => dataRoot, store }) };
}

describe('savedSelectionState', () => {
  it('gives back the elections and constituencies saved', () => {
    const { state } = setup();
    expect(state.current).toBeUndefined();
    state.save({ electionId: ['e2'], constituencyId: ['c1'] });
    expect(state.current?.elections.map((e) => e.id)).toEqual(['e2']);
    expect(state.current?.constituencies.map((c) => c.id)).toEqual(['c1']);
  });

  it('writes only what has changed, because each write puts off the removal of the answers', () => {
    const { set, state } = setup({ electionId: [], constituencyId: ['c1'] });
    state.save({ electionId: [], constituencyId: ['c1'] });
    expect(set).not.toHaveBeenCalled();
    state.save({ electionId: [], constituencyId: ['c2'] });
    expect(set).toHaveBeenCalledOnce();
  });

  it.each([
    [{ electionId: ['gone'], constituencyId: ['c1'] }],
    [{ electionId: ['e1'], constituencyId: ['c1', 'gone'] }],
    [{ electionId: [], constituencyId: [] }],
    [{ electionId: 'e1' }],
    ['e1'],
    [[]]
  ])('reads %j as nothing saved', (stored) => {
    expect(setup(stored).state.current).toBeUndefined();
  });
});
