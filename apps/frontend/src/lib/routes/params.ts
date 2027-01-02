////////////////////////////////////////////////////////////////////
// Param names
////////////////////////////////////////////////////////////////////

/**
 * An allowed route or search parameter.
 */
export type Param = RouteParam | SelectionSearchParam;

////////////////////////////////////////////////////////////////////
// The two election keys
// ----------------------------------------------------------------
// `electionTab` is a route param: the one election whose `/results/[[electionTab]]/...` page is drawn.
// `electionId` is a search param: the elections a selection names. So is `constituencyId`.
// The Voter App keeps its selection for the visit (see `#lib/voterFlow/selectionCookie.ts`) and writes neither into an address; it reads them from an address made earlier. The Contestant App's nomination editor passes them from step to step.
////////////////////////////////////////////////////////////////////

/**
 * The names of the `Params` that are route params.
 */
export const ROUTE_PARAMS = [
  'categoryId',
  'electionTab',
  'entity',
  'entityId',
  'entityTab',
  'entityType',
  'extEndpoint',
  'extPage',
  'extRest',
  'group',
  'id',
  'jobId',
  'project',
  'questionId',
  'textKey'
] as const;

export type RouteParam = (typeof ROUTE_PARAMS)[number];

export function isRouteParam(key: string): key is RouteParam {
  return ROUTE_PARAMS.includes(key as RouteParam);
}

/**
 * The names of the `Params` that are search params: the elections and constituencies of a selection. They do not persist between route changes: a caller that wants them in an address passes them.
 */
export const SELECTION_SEARCH_PARAMS = ['constituencyId', 'electionId'] as const;

export type SelectionSearchParam = (typeof SELECTION_SEARCH_PARAMS)[number];

////////////////////////////////////////////////////////////////////
// Param value types
////////////////////////////////////////////////////////////////////

/**
 * The names of the `Params` that are accept multiple values. Make sure these match the types in `Params`.
 *
 * `electionTab` is NOT a member of this array — the route segment is always singular (one selected election per results-tab render).
 */
export const ARRAY_PARAMS = ['constituencyId', 'electionId'] as const;

export type ArrayParam = (typeof ARRAY_PARAMS)[number];

export function isArrayParam(key: string): key is ArrayParam {
  return ARRAY_PARAMS.includes(key as ArrayParam);
}

/**
 * The types route or query params.
 */
export type NamedParams = {
  [TParam in Param]: TParam extends ArrayParam ? string | Array<string> : string;
};

/**
 * Any params that can be passed to `buildRoute`.
 */
export type Params = NamedParams & Record<string, string | Array<string>>;
