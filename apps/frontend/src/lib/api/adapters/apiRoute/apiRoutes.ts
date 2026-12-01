import { DP_METHOD } from '#lib/api/base/dataTypes.ts';
import { API_ROOT } from '#lib/api/base/universalApiRoutes.ts';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

export const API_GET_ROUTES = Object.fromEntries(
  Object.keys(DP_METHOD).map((collection) => [collection, `${API_ROOT}/data/${collection}`])
) as Record<keyof typeof DP_METHOD, string>;

export type ApiGetRoute = keyof typeof API_GET_ROUTES;

export const API_POST_ROUTES = {
  setFeedback: `${API_ROOT}/feedback`
};

export type ApiPostRoute = keyof typeof API_POST_ROUTES;

export const API_ROUTES = { ...API_GET_ROUTES, ...API_POST_ROUTES };

export type ApiRoute = keyof typeof API_ROUTES;

export type ApiRouteReturnType<TApi extends ApiRoute> = TApi extends ApiGetRoute
  ? DPDataType[TApi]
  : DataApiActionResult;
