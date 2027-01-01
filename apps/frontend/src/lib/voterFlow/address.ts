import { FIRST_QUESTION_ID, ROUTE } from '#lib/routes/index.ts';
import { VIEW_ROUTES } from './views';
import type { Route } from '#lib/routes/index.ts';
import type { AskableView, Intent } from './views';

/** The view of each route id. The results have a second route, which names the list and the open entity. */
const VIEW_OF_ROUTE_ID: ReadonlyMap<string, AskableView> = new Map([
  ...(Object.entries(VIEW_ROUTES) as Array<[AskableView, Route]>).map(([view, route]) => [ROUTE[route], view] as const),
  [ROUTE.ResultEntity, 'results']
]);

/** The intent an address states, or `undefined` for a route that is no view of the Voter App. */
export function intentOfRoute(routeId: string | null, params: Partial<Record<string, string>>): Intent | undefined {
  const view = routeId ? VIEW_OF_ROUTE_ID.get(routeId) : undefined;
  if (!view) return undefined;
  const { questionId, categoryId } = params;
  return {
    view,
    ...(view === 'question' && questionId && questionId !== FIRST_QUESTION_ID && { questionId }),
    ...(view === 'categoryIntro' && categoryId && { categoryId })
  };
}

/** The route of an intent and its params, as the route builder takes them. */
export function routeOfIntent({ view, questionId, categoryId }: Intent): {
  route: Route;
  questionId?: string;
  categoryId?: string;
} {
  return { route: VIEW_ROUTES[view], ...(questionId && { questionId }), ...(categoryId && { categoryId }) };
}
