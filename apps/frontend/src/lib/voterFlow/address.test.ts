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

  it('read the address of an entity of the results as the results', () => {
    expect(intentOfRoute(ROUTE.ResultEntity, { id: 'x' })).toEqual({ view: 'results' });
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
