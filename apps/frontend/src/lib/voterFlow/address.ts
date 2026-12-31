/**
 * The address of a view, both ways. The route tree is only this grammar: a route file decides nothing.
 */

import { FIRST_QUESTION_ID, ROUTE } from '#lib/routes/index.ts';
import { entityTypeForPlural, pluralForEntityType } from '#lib/routes/resultsRoutes.ts';
import type { EntityType } from '@openvaa/data';
import type { Route, RouteOptions } from '#lib/routes/index.ts';
import type { Intent, LinkedEntity, OpenViewId, ResultsTab } from './views';

const ROUTE_OF_VIEW: Record<OpenViewId, Route> = {
  home: 'Home',
  intro: 'Intro',
  info: 'Info',
  about: 'About',
  privacy: 'Privacy',
  nominations: 'Nominations',
  elections: 'Elections',
  constituencies: 'Constituencies',
  questionsIntro: 'Questions',
  categoryIntro: 'QuestionCategory',
  question: 'Question',
  results: 'Results',
  bookmarks: 'Bookmarks',
  comparison: 'BookmarksCompare'
};

const VIEW_OF_ROUTE_ID = new Map<string, OpenViewId>(
  (Object.entries(ROUTE_OF_VIEW) as Array<[OpenViewId, Route]>).map(([view, route]) => [ROUTE[route], view])
);

/**
 * What the address of a page asks for, or `undefined` for an address outside the Voter App's views.
 * @param page - The route id and the route params of the address.
 */
export function intentOfPage(page: {
  route: { id: string | null };
  params?: Record<string, string>;
  url?: { searchParams: Pick<URLSearchParams, 'get'> };
}): Intent | undefined {
  const id = page.route.id;
  if (id == null) return undefined;
  // Every address below the results is a place within the one results view.
  if (id.startsWith(`${ROUTE.Results}/`)) {
    const { electionTab, entityTab, entity: type, id: entityId } = page.params ?? {};
    const tab = entityTypeForPlural(entityTab) as ResultsTab | undefined;
    const nominationId = page.url?.searchParams.get('nominationId') ?? undefined;
    return {
      view: 'results',
      ...(electionTab && { electionId: electionTab }),
      ...(tab && { tab }),
      ...(type &&
        entityId && {
          entity: { type: type as LinkedEntity['type'], id: entityId, ...(nominationId && { nominationId }) }
        })
    };
  }
  const view = VIEW_OF_ROUTE_ID.get(id);
  if (!view) return undefined;
  const { questionId, categoryId } = page.params ?? {};
  if (view === 'question') return questionId && questionId !== FIRST_QUESTION_ID ? { view, questionId } : { view };
  if (view === 'categoryIntro') return { view, categoryId };
  return { view };
}

/** The route of a wanted view, for the route builder. */
export function routeOfIntent({
  view,
  questionId,
  categoryId,
  electionId,
  tab,
  entity
}: Intent): Exclude<RouteOptions, string> {
  if (view === 'results') {
    const entityTab = pluralForEntityType((tab ?? entity?.type) as EntityType | undefined);
    // Each member is written, also when absent: the route builder keeps the route params of the present address otherwise.
    return {
      route: 'ResultEntity',
      electionTab: electionId,
      entityTab,
      entity: entity?.type,
      id: entity?.id,
      ...(entity?.nominationId && { nominationId: entity.nominationId })
    };
  }
  return {
    route: ROUTE_OF_VIEW[view],
    ...(view === 'question' && questionId ? { questionId } : {}),
    ...(view === 'categoryIntro' && categoryId ? { categoryId } : {})
  };
}
