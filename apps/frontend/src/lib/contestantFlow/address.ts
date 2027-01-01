import { hasNomination } from '#contestant/tasks/index.ts';
import { entityPageOf } from '#lib/routes/contestantEntityPage.ts';
import { CONTESTANT_PROT, ROUTE } from '#lib/routes/index.ts';
import { VIEW_ROUTES } from './views';
import type { Route } from '#lib/routes/index.ts';
import type { Resolution } from './controller';
import type { ContestantFacts, EntityFacts } from './facts';
import type { AskableView, EntityRef, Intent } from './views';

/** The view of each route id. The app root's page is in the protected group, which its route, built as the app's own address, does not say. */
const VIEW_OF_ROUTE_ID: ReadonlyMap<string, AskableView> = new Map([
  ...(Object.entries(VIEW_ROUTES) as Array<[AskableView, Route]>).map(([view, route]) => [ROUTE[route], view] as const),
  [CONTESTANT_PROT, 'home']
]);
const VIEW_OF_ROUTE: ReadonlyMap<Route, AskableView> = new Map(
  (Object.entries(VIEW_ROUTES) as Array<[AskableView, Route]>).map(([view, route]) => [route, view])
);

type Params = Partial<Record<string, string>>;

/** The params of an address as the route builder takes them: a search param may hold a list. */
type TargetParams = Partial<Record<string, string | ReadonlyArray<string>>>;

/** The intent of an entity page asked without an entity, such as `profile` or `questions/<id>`, or `undefined` for anything else. */
export function intentOfEntityPage(page: string): Intent | undefined {
  const found = entityPageOf(page);
  const view = found && VIEW_OF_ROUTE.get(found.route);
  return view && { view, ...(found.questionId && { questionId: found.questionId }) };
}

/** The intent an address states, or `undefined` for a route that is not a view of the Contestant App. */
export function intentOfRoute(routeId: string | null, params: Params): Intent | undefined {
  if (routeId === ROUTE.ContestantAppEntityResolver) return intentOfEntityPage(params.page ?? '') ?? { view: 'home' };
  const view = routeId ? VIEW_OF_ROUTE_ID.get(routeId) : undefined;
  if (!view) return undefined;
  const { entityType, entityId, questionId } = params;
  return {
    view,
    ...(entityType && entityId && { entity: { type: entityType, id: entityId } }),
    ...(questionId && { questionId })
  };
}

/** The route of an askable view and its params, as the route builder takes them. */
export function routeOfIntent({ view, entity, questionId, params }: Intent): { route: Route } & TargetParams {
  return {
    ...params,
    route: VIEW_ROUTES[view],
    ...(entity && { entityType: entity.type, entityId: entity.id }),
    ...(questionId && { questionId })
  };
}

/** A route of the Contestant App with its params, as a page names where it leads. */
export type RouteTarget = Route | ({ route: Route } & TargetParams);

/**
 * The intent of a route a page names, or `undefined` for a route that is no view of the Contestant App. Params the view does not read itself are carried in the intent's `params`.
 */
export function intentOfRouteTarget(target: RouteTarget): Intent | undefined {
  const { route, entityType, entityId, questionId, ...rest } = typeof target === 'string' ? { route: target } : target;
  const view = VIEW_OF_ROUTE.get(route);
  if (!view) return undefined;
  const params = Object.fromEntries(
    Object.entries(rest).filter((entry): entry is [string, string | ReadonlyArray<string>] => !!entry[1]?.length)
  );
  return {
    view,
    ...(typeof entityType === 'string' &&
      typeof entityId === 'string' && { entity: { type: entityType, id: entityId } }),
    ...(typeof questionId === 'string' && { questionId }),
    ...(Object.keys(params).length > 0 && { params })
  };
}

/** The intent a resolution can be asked for again with: its own view, or the app root for a view shown only in place. */
export function intentOfResolution({ view, entity, questionId }: Resolution): Intent {
  return view in VIEW_ROUTES ? { view: view as AskableView, entity, questionId } : { view: 'home' };
}

/** What the loads of the protected routes have read, as each hands it on to the next. */
export type FlowData = {
  gate?: string | null;
  entities?: ReadonlyArray<EntityRef> | null;
  actAs?: { entityType: string; entityId: string };
  entityReadFailed?: boolean;
  contestantUserData?: { nominations?: ReadonlyArray<unknown> | null } | null;
  nominationScope?: { editable: boolean; admissibleElectionIds: ReadonlyArray<unknown> };
};

/**
 * The facts of a signed-in caller the protected layout served, from the data its loads have returned so far.
 * @param data - The merged data of the loads above the asker.
 * @param entity - The entity the address names, once its load has run.
 * @param previewOpen - The preview's rule, where it has been read.
 */
export function factsOfData(data: FlowData, entity?: EntityRef, previewOpen?: boolean): ContestantFacts {
  const actsAs = data.actAs && { type: data.actAs.entityType, id: data.actAs.entityId };
  return {
    signedIn: true,
    admin: actsAs ? { kind: 'actsAs', entity: actsAs } : { kind: 'none' },
    gate: data.gate,
    entities: data.entities,
    entity: entity && entityFactsOf(data, entity, previewOpen)
  };
}

function entityFactsOf(data: FlowData, ref: EntityRef, previewOpen?: boolean): EntityFacts | undefined {
  if (data.entityReadFailed) return { ref, read: 'failed' };
  const userData = data.contestantUserData;
  if (userData === undefined) return undefined;
  if (!userData) return { ref, read: 'missing' };
  const scope = data.nominationScope;
  return {
    ref,
    read: 'ok',
    hasNomination: userData.nominations ? hasNomination(userData.nominations) : undefined,
    editorOpen: scope && scope.editable && scope.admissibleElectionIds.length > 0,
    previewOpen
  };
}
