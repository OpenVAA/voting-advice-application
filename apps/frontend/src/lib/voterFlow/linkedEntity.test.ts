import { describe, expect, it } from 'vitest';
import { linkedEntityOfAddress, linkedNoticeOf, selectionWithPlace } from './linkedEntity';

const PLACE = { nominationId: 'n1', electionId: 'e2', constituencyId: 'c2' };

describe('the candidate or party an address names', () => {
  it.each([
    ['/results/e1/candidates/candidate/c-1', { type: 'candidate', id: 'c-1' }],
    ['/sv/results/e1/organizations/organization/o-1?nominationId=n', { type: 'organization', id: 'o-1' }],
    ['/results/candidates/candidate/c-1#top', { type: 'candidate', id: 'c-1' }]
  ])('is read from %s', (address, entity) => {
    expect(linkedEntityOfAddress(address)).toEqual(entity);
  });

  it.each(['/results', '/results/e1/candidates', '/questions/candidate/c-1', '/results/e1/candidates/other/c-1'])(
    'is none in %s',
    (address) => {
      expect(linkedEntityOfAddress(address)).toBeUndefined();
    }
  );
});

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
