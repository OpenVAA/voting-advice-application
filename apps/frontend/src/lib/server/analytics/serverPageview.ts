/**
 * The server's own pageview count: a page request the server rendered for a visitor is counted from the request itself, with no script in the browser involved.
 *
 * ## What counts
 *
 * A `GET` document navigation that SvelteKit rendered as a page: not a data, sub- or remote-function request, a route that produces a pageview, status 200 with an HTML body, no `Sec-GPC` header of any value, `Sec-Fetch-Mode: navigate` with `Sec-Fetch-Dest: document`, and none of the speculative-load headers `Sec-Purpose`, `Purpose`, `X-Purpose` and `X-Moz`, so a prefetch, a prerender or a preview is not counted, whichever of them the browser marks it with. A browser that sends no `Sec-Fetch-*` headers is not counted either, so every count is a lower bound.
 *
 * ## What a count holds
 *
 * The app, the route id, the locale and the route's allowed parameters. No time is read here; the window stamps every count with the start of its hour. No client address, no software description and no forwarded header is read.
 */
import { appOfRoute } from '$lib/analytics/appOfRoute';
import { allowedPageviewParams, isPageviewRoute } from '$lib/analytics/pageviewRoutes';
import type { Handle, RequestEvent } from '@sveltejs/kit';
import type { AnalyticsApp } from '$lib/analytics/modes';

/** Everything the count decision reads from one request and its response. */
export type PageviewFacts = {
  method: string;
  isDataRequest: boolean;
  isSubRequest: boolean;
  isRemoteRequest: boolean;
  /** The matched route id, or `null` when no route matched. */
  routeId: string | null;
  params: Readonly<Record<string, string | undefined>>;
  locale: string;
  status: number;
  contentType: string | null;
  /** The request headers read, each `null` when absent. */
  headers: {
    secGpc: string | null;
    secFetchMode: string | null;
    secFetchDest: string | null;
    secPurpose: string | null;
    /** `Purpose`, the legacy form of `Sec-Purpose`. */
    purpose: string | null;
    /** `X-Purpose`, sent on a preview load. */
    xPurpose: string | null;
    /** `X-Moz`, sent on a Firefox prefetch. */
    xMoz: string | null;
  };
};

/** What one counted pageview is aggregated by. */
export type PageviewKey = {
  app: AnalyticsApp;
  routeId: string;
  locale: string;
  params: Record<string, string>;
};

/**
 * Decide whether a request is a counted pageview, and what it is counted as.
 *
 * @param facts - The request's and response's facts, from {@link factsOf}.
 * @returns The count's key, or `undefined` when the request is not counted.
 */
export function pageviewKeyOf(facts: PageviewFacts): PageviewKey | undefined {
  const { routeId, headers } = facts;
  if (facts.method !== 'GET') return undefined;
  if (facts.isDataRequest || facts.isSubRequest || facts.isRemoteRequest) return undefined;
  if (routeId === null || !isPageviewRoute(routeId)) return undefined;
  if (facts.status !== 200 || !facts.contentType?.startsWith('text/html')) return undefined;
  // Any presence of the header is the objection, whatever its value, as in the relay.
  if (headers.secGpc !== null) return undefined;
  if (headers.secFetchMode !== 'navigate' || headers.secFetchDest !== 'document') return undefined;
  if (isSpeculativeLoad(headers)) return undefined;
  const app = appOfRoute(routeId);
  if (app === undefined) return undefined;
  return { app, routeId, locale: facts.locale, params: allowedPageviewParams(routeId, facts.params) };
}

/** Whether any speculative-load header is present, whatever its value: such a load may never be shown to the visitor. */
function isSpeculativeLoad(headers: PageviewFacts['headers']): boolean {
  return headers.secPurpose !== null || headers.purpose !== null || headers.xPurpose !== null || headers.xMoz !== null;
}

/**
 * Read the facts the count decision needs, and nothing else, from a request and its response.
 *
 * @param event - The request event; `locals.currentLocale` must already be set.
 * @param response - The resolved response.
 * @returns The facts.
 */
export function factsOf(event: RequestEvent, response: Response): PageviewFacts {
  const { headers } = event.request;
  return {
    method: event.request.method,
    isDataRequest: event.isDataRequest,
    isSubRequest: event.isSubRequest,
    isRemoteRequest: event.isRemoteRequest,
    routeId: event.route.id,
    params: event.params,
    locale: event.locals.currentLocale,
    status: response.status,
    contentType: response.headers.get('content-type'),
    headers: {
      secGpc: headers.get('sec-gpc'),
      secFetchMode: headers.get('sec-fetch-mode'),
      secFetchDest: headers.get('sec-fetch-dest'),
      secPurpose: headers.get('sec-purpose'),
      purpose: headers.get('purpose'),
      xPurpose: headers.get('x-purpose'),
      xMoz: headers.get('x-moz')
    }
  };
}

/** What the pageview handle uses from its surroundings. */
export type ServerPageviewDeps = {
  /** Whether a provider is active; nothing is counted otherwise. */
  active: () => boolean;
  /** Whether the project's voter app is open to an anonymous visitor; asked only for a voter route. */
  voterAppOpen: () => Promise<boolean>;
  /** Count one pageview in the current window. */
  add: (key: PageviewKey) => void;
};

/**
 * Create the handle that counts a server-rendered pageview. It must be the last handle of the sequence, so that it sees the final response, the locale is set and the app gate's redirects never reach it.
 *
 * It only observes: the response is returned unchanged and before anything about the count is decided. The voter-open check and the add run detached after it, so no visitor waits for them; a failure in either is swallowed and that count is lost.
 *
 * @param deps - Whether a provider is active, the voter-open check and the window's `add`.
 * @returns The handle.
 */
export function createServerPageviewHandle({ active, voterAppOpen, add }: ServerPageviewDeps): Handle {
  return async ({ event, resolve }) => {
    const response = await resolve(event);
    if (!active()) return response;
    const key = pageviewKeyOf(factsOf(event, response));
    if (key === undefined) return response;
    void (async () => {
      try {
        if (key.app === 'voter' && !(await voterAppOpen())) return;
        add(key);
      } catch {
        // A lost count; nothing about the request is logged.
      }
    })();
    return response;
  };
}
