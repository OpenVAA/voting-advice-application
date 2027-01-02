import { describe, expect, it } from 'vitest';
import { FIRST_QUESTION_ID, ROUTE } from '#lib/routes/index.ts';
import { intentOfRoute, routeOfIntent } from './address';
import { ASKABLE_VIEWS, VIEW_ROUTES } from './views';

describe('the addresses of the Voter App views', () => {
  it('give every askable view an address that states it', () => {
    for (const view of ASKABLE_VIEWS) {
      expect(intentOfRoute(ROUTE[VIEW_ROUTES[view]], {})).toEqual({ view });
      expect(routeOfIntent({ view })).toEqual({ route: VIEW_ROUTES[view] });
    }
  });

  it('read the question and the category only where the view has one', () => {
    expect(intentOfRoute(ROUTE.Question, { questionId: 'q1', categoryId: 'c1' })).toEqual({
      view: 'question',
      questionId: 'q1'
    });
    expect(intentOfRoute(ROUTE.QuestionCategory, { questionId: 'q1', categoryId: 'c1' })).toEqual({
      view: 'categoryIntro',
      categoryId: 'c1'
    });
    expect(intentOfRoute(ROUTE.Results, { questionId: 'q1' })).toEqual({ view: 'results' });
  });

  it('read the placeholder of the first question as no question', () => {
    expect(intentOfRoute(ROUTE.Question, { questionId: FIRST_QUESTION_ID })).toEqual({ view: 'question' });
  });

  it('read the place within the results: the election, the list and the open details', () => {
    expect(
      intentOfRoute(ROUTE.ResultEntity, { electionTab: 'e1', entityTab: 'organizations', entity: 'candidate', id: 'x' })
    ).toEqual({ view: 'results', electionId: 'e1', tab: 'organization', entity: { type: 'candidate', id: 'x' } });
    expect(intentOfRoute(ROUTE.ResultEntity, { electionTab: 'e1' })).toEqual({ view: 'results', electionId: 'e1' });
    expect(intentOfRoute(ROUTE.ResultEntity, {})).toEqual({ view: 'results' });
  });

  it('say what is wrong with an address of the results that names half of the details or nothing', () => {
    expect(
      intentOfRoute(ROUTE.ResultEntity, { electionTab: 'e1', entityTab: 'candidates', entity: 'candidate' })
    ).toEqual({ view: 'results', electionId: 'e1', tab: 'candidate', malformed: 'details' });
    expect(intentOfRoute(ROUTE.ResultEntity, { electionTab: 'e1', entityTab: 'candidates', id: 'x' })).toEqual({
      view: 'results',
      electionId: 'e1',
      tab: 'candidate',
      malformed: 'details'
    });
    expect(intentOfRoute(ROUTE.ResultEntity, { electionTab: 'e1', id: 'nonsense' })).toEqual({
      view: 'results',
      electionId: 'e1',
      malformed: 'segment'
    });
  });

  it('write a place within the results in full, so that the route builder keeps nothing of the present address', () => {
    expect(routeOfIntent({ view: 'results', electionId: 'e1' })).toEqual({
      route: 'ResultEntity',
      electionTab: 'e1',
      entityTab: undefined,
      entity: undefined,
      id: undefined
    });
    expect(
      routeOfIntent({ view: 'results', electionId: 'e1', tab: 'candidate', entity: { type: 'candidate', id: 'x' } })
    ).toEqual({ route: 'ResultEntity', electionTab: 'e1', entityTab: 'candidates', entity: 'candidate', id: 'x' });
  });

  it('state nothing for a route of another app or none', () => {
    expect(intentOfRoute(ROUTE.ContestantAppHome, {})).toBeUndefined();
    expect(intentOfRoute(null, {})).toBeUndefined();
  });

  it('write the params of an intent for the route builder', () => {
    expect(routeOfIntent({ view: 'question', questionId: 'q1' })).toEqual({ route: 'Question', questionId: 'q1' });
    expect(routeOfIntent({ view: 'categoryIntro', categoryId: 'c1' })).toEqual({
      route: 'QuestionCategory',
      categoryId: 'c1'
    });
  });
});
