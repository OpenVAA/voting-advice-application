import { entityTypeForPlural, FIRST_QUESTION_ID, pluralForEntityType, ROUTE } from '#lib/routes/index.ts';
import { VIEW_ROUTES } from './views';
import type { EntityType } from '@openvaa/data';
import type { EntityPlural, Route } from '#lib/routes/index.ts';
import type { AskableView, Intent } from './views';

/** The view of each route id. The results have a second route, which names the list and the open entity. */
const VIEW_OF_ROUTE_ID: ReadonlyMap<string, AskableView> = new Map([
  ...(Object.entries(VIEW_ROUTES) as Array<[AskableView, Route]>).map(([view, route]) => [ROUTE[route], view] as const),
  [ROUTE.ResultEntity, 'results']
]);

/**
 * The place within the results that an address states. Every segment is optional, so one that fails its matcher is read as the next: a last segment with neither a list nor a type before it names nothing.
 */
function placeOfParams({
  electionTab,
  entityTab,
  entity,
  id
}: Partial<Record<string, string>>): Pick<Intent, 'electionId' | 'tab' | 'entity' | 'malformed'> {
  const tab = entityTypeForPlural(entityTab);
  return {
    ...(electionTab && { electionId: electionTab }),
    ...(tab && { tab }),
    ...(entity && id && { entity: { type: entity as EntityType, id } }),
    ...(id && !entity && !entityTab ? { malformed: 'segment' } : !entity !== !id && { malformed: 'details' })
  };
}

/** The intent an address states, or `undefined` for a route that is no view of the Voter App. */
export function intentOfRoute(routeId: string | null, params: Partial<Record<string, string>>): Intent | undefined {
  const view = routeId ? VIEW_OF_ROUTE_ID.get(routeId) : undefined;
  if (!view) return undefined;
  const { questionId, categoryId } = params;
  return {
    view,
    ...(view === 'question' && questionId && questionId !== FIRST_QUESTION_ID && { questionId }),
    ...(view === 'categoryIntro' && categoryId && { categoryId }),
    ...(view === 'results' && placeOfParams(params))
  };
}

/** The route of an intent and its params, as the route builder takes them. */
export type IntentRoute = {
  route: Route;
  questionId?: string;
  categoryId?: string;
  electionTab?: string;
  entityTab?: EntityPlural;
  entity?: string;
  id?: string;
};

/**
 * The route of an intent and its params, as the route builder takes them.
 *
 * A place within the results is written in full, with each member it leaves out as `undefined`: the route builder keeps the params of the present address otherwise.
 */
export function routeOfIntent({ view, questionId, categoryId, electionId, tab, entity }: Intent): IntentRoute {
  if (view === 'results' && (electionId || tab || entity))
    return {
      route: 'ResultEntity',
      electionTab: electionId,
      entityTab: pluralForEntityType(tab),
      entity: entity?.type,
      id: entity?.id
    };
  return { route: VIEW_ROUTES[view], ...(questionId && { questionId }), ...(categoryId && { categoryId }) };
}
