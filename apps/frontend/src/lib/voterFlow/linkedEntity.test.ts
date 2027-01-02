import { describe, expect, it } from 'vitest';
import { linkedNoticeOf, selectionWithPlace } from './linkedEntity';

const PLACE = { nominationId: 'n1', electionId: 'e2', constituencyId: 'c2' };

describe('the notice', () => {
  it('says at the results whether it is nominated elsewhere or nowhere', () => {
    expect(linkedNoticeOf('results', [PLACE])).toBe('elsewhere');
    expect(linkedNoticeOf('results', [])).toBe('missing');
  });

  it('offers a selection at a step only when a place is known', () => {
    expect(linkedNoticeOf('step', [PLACE])).toBe('suggestsSelection');
    expect(linkedNoticeOf('step', [])).toBeUndefined();
  });
});

describe('the selection that holds a place', () => {
  it("keeps the chosen elections, adds the place's own and takes its constituency", () => {
    expect(selectionWithPlace(['e1'], PLACE)).toEqual({ electionId: ['e1', 'e2'], constituencyId: ['c2'] });
    expect(selectionWithPlace(['e2'], PLACE)).toEqual({ electionId: ['e2'], constituencyId: ['c2'] });
  });
});
