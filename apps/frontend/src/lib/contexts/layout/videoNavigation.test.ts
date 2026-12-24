import { describe, expect, it } from 'vitest';
import { videoNavigationAction } from './videoNavigation';
import type { VideoNavigationEnd } from './videoNavigation';

const RESULTS = '/(voters)/(located)/results';
const LIST_ROUTE = '/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]';

function at(params: Record<string, string | undefined> = {}, routeId: string | null = LIST_ROUTE): VideoNavigationEnd {
  return { route: { id: routeId }, params };
}

const LIST = at({ electionTab: 'e1', entityTab: 'candidates' });
const DRAWER = at({ electionTab: 'e1', entityTab: 'candidates', entity: 'candidate', id: 'c1' });

describe('videoNavigationAction', () => {
  it('clears without a scope', () => {
    expect(videoNavigationAction(undefined, LIST, at({ electionTab: 'e2' }))).toBe('clear');
  });

  it('clears when the target leaves the scope', () => {
    expect(videoNavigationAction(RESULTS, LIST, at({}, '/(voters)/(located)/questions'))).toBe('clear');
  });

  it('clears when there is no target route', () => {
    expect(videoNavigationAction(RESULTS, LIST, null)).toBe('clear');
    expect(videoNavigationAction(RESULTS, LIST, at({}, null))).toBe('clear');
  });

  it('pauses when the entity drawer opens', () => {
    expect(videoNavigationAction(RESULTS, LIST, DRAWER)).toBe('pause');
  });

  it.each([
    ['an election tab switch', LIST, at({ electionTab: 'e2', entityTab: 'candidates' })],
    ['an entity tab switch', LIST, at({ electionTab: 'e1', entityTab: 'organizations' })],
    ['closing the drawer', DRAWER, LIST],
    ['moving the drawer to another entity', DRAWER, at({ electionTab: 'e1', entity: 'candidate', id: 'c2' })],
    ['a first navigation from outside the app', null, LIST]
  ])('keeps the video on %s', (_name, from, to) => {
    expect(videoNavigationAction(RESULTS, from, to)).toBe('keep');
  });
});
