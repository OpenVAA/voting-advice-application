import { describe, expect, it } from 'vitest';
import { CONTESTANT_VIEWS } from '#lib/commands/contestant/moves.ts';
import { intentOfRouteTarget, routeOfIntent } from './address';
import { VIEW_ROUTES } from './views';

describe('the views a move can ask for', () => {
  it('are the views the controller has a route for', () => {
    expect([...CONTESTANT_VIEWS].sort()).toEqual(Object.keys(VIEW_ROUTES).sort());
  });
});

describe('a route a page names', () => {
  it('is read as the view it shows', () => {
    expect(intentOfRouteTarget('ContestantAppEntityHome')).toEqual({ view: 'entityHome' });
    expect(intentOfRouteTarget({ route: 'ContestantAppQuestion', questionId: 'q' })).toEqual({
      view: 'question',
      questionId: 'q'
    });
  });

  it('keeps the params the view does not read itself, and comes back as the same route', () => {
    const target = {
      route: 'ContestantAppNominationConstituencies',
      entityType: 'candidate',
      entityId: 'a',
      nominationElectionId: ['e1', 'e2']
    } as const;
    const intent = intentOfRouteTarget(target);
    expect(intent).toEqual({
      view: 'nominationConstituencies',
      entity: { type: 'candidate', id: 'a' },
      params: { nominationElectionId: ['e1', 'e2'] }
    });
    expect(routeOfIntent(intent!)).toEqual(target);
  });

  it('is no intent when it is no view of the app', () => {
    expect(intentOfRouteTarget('Home')).toBeUndefined();
    expect(intentOfRouteTarget('ContestantAppIdentityProviderAuthorize')).toBeUndefined();
  });
});
