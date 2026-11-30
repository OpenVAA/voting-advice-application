/**
 * The server pageview count: which document requests count, what a count holds, and how the handle defers the voter-open check and the add until after the response.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { ADMIN_PROT, CONTESTANT_PROT, ROUTE } from '$lib/routes/route';
import { createServerPageviewHandle, factsOf, pageviewKeyOf } from './serverPageview';
import type { RequestEvent } from '@sveltejs/kit';
import type { PageviewFacts, PageviewKey } from './serverPageview';

const QUESTION_ID = 'q-1';

/** The facts of a counted document load of a voter question page. */
function countedFacts(overrides: Partial<PageviewFacts> = {}): PageviewFacts {
  return {
    method: 'GET',
    isDataRequest: false,
    isSubRequest: false,
    isRemoteRequest: false,
    routeId: ROUTE.Question,
    params: { questionId: QUESTION_ID, lang: 'not-allowed' },
    locale: 'en',
    status: 200,
    contentType: 'text/html; charset=utf-8',
    headers: {
      secGpc: null,
      secFetchMode: 'navigate',
      secFetchDest: 'document',
      secPurpose: null,
      purpose: null,
      xPurpose: null,
      xMoz: null
    },
    ...overrides
  };
}

/** The counted facts with some of their headers replaced. */
function withHeaders(headers: Partial<PageviewFacts['headers']>): PageviewFacts {
  const base = countedFacts();
  return { ...base, headers: { ...base.headers, ...headers } };
}

describe('pageviewKeyOf', () => {
  it('counts a document GET of a pageview route with status 200 HTML', () => {
    expect(pageviewKeyOf(countedFacts())).toStrictEqual({
      app: 'voter',
      routeId: ROUTE.Question,
      locale: 'en',
      params: { questionId: QUESTION_ID }
    });
  });

  it('counts an admin and a contestant document load under their own app', () => {
    expect(pageviewKeyOf(countedFacts({ routeId: ADMIN_PROT, params: {} }))?.app).toBe('admin');
    expect(pageviewKeyOf(countedFacts({ routeId: CONTESTANT_PROT, params: {} }))?.app).toBe('contestant');
  });

  it('does not count a POST', () => {
    expect(pageviewKeyOf(countedFacts({ method: 'POST' }))).toBeUndefined();
  });

  it('does not count a HEAD', () => {
    expect(pageviewKeyOf(countedFacts({ method: 'HEAD' }))).toBeUndefined();
  });

  it('does not count a data request', () => {
    expect(pageviewKeyOf(countedFacts({ isDataRequest: true }))).toBeUndefined();
  });

  it('does not count a sub-request', () => {
    expect(pageviewKeyOf(countedFacts({ isSubRequest: true }))).toBeUndefined();
  });

  it('does not count a remote-function request', () => {
    expect(pageviewKeyOf(countedFacts({ isRemoteRequest: true }))).toBeUndefined();
  });

  it('does not count a request that matched no route', () => {
    expect(pageviewKeyOf(countedFacts({ routeId: null }))).toBeUndefined();
  });

  it('does not count an endpoint', () => {
    expect(pageviewKeyOf(countedFacts({ routeId: '/api/usage', params: {} }))).toBeUndefined();
  });

  it('does not count a page without a pageview', () => {
    expect(pageviewKeyOf(countedFacts({ routeId: ROUTE.AuthConfirm, params: {} }))).toBeUndefined();
  });

  it('does not count a redirect', () => {
    expect(pageviewKeyOf(countedFacts({ status: 302 }))).toBeUndefined();
  });

  it('does not count a missing page', () => {
    expect(pageviewKeyOf(countedFacts({ status: 404 }))).toBeUndefined();
  });

  it('does not count a server error', () => {
    expect(pageviewKeyOf(countedFacts({ status: 500 }))).toBeUndefined();
  });

  it('does not count a response that is not HTML', () => {
    expect(pageviewKeyOf(countedFacts({ contentType: 'application/json' }))).toBeUndefined();
  });

  it('does not count a response with no content type', () => {
    expect(pageviewKeyOf(countedFacts({ contentType: null }))).toBeUndefined();
  });

  it('does not count a request carrying Sec-GPC: 1', () => {
    expect(pageviewKeyOf(withHeaders({ secGpc: '1' }))).toBeUndefined();
  });

  it('does not count a request carrying Sec-GPC with any value', () => {
    expect(pageviewKeyOf(withHeaders({ secGpc: '0' }))).toBeUndefined();
    expect(pageviewKeyOf(withHeaders({ secGpc: '' }))).toBeUndefined();
  });

  it('does not count a no-cors fetch', () => {
    expect(pageviewKeyOf(withHeaders({ secFetchMode: 'no-cors' }))).toBeUndefined();
  });

  it('does not count a fetch whose destination is not a document', () => {
    expect(pageviewKeyOf(withHeaders({ secFetchDest: 'empty' }))).toBeUndefined();
  });

  it('does not count a request without the Sec-Fetch headers', () => {
    expect(pageviewKeyOf(withHeaders({ secFetchMode: null, secFetchDest: null }))).toBeUndefined();
  });

  it('does not count a prefetch', () => {
    expect(pageviewKeyOf(withHeaders({ secPurpose: 'prefetch' }))).toBeUndefined();
  });

  it('does not count a prerender', () => {
    expect(pageviewKeyOf(withHeaders({ secPurpose: 'prefetch;prerender' }))).toBeUndefined();
  });

  it('does not count a prefetch marked with the legacy Purpose header', () => {
    expect(pageviewKeyOf(withHeaders({ purpose: 'prefetch' }))).toBeUndefined();
  });

  it('does not count a preview marked with X-Purpose', () => {
    expect(pageviewKeyOf(withHeaders({ xPurpose: 'preview' }))).toBeUndefined();
  });

  it('does not count a Firefox prefetch marked with X-Moz', () => {
    expect(pageviewKeyOf(withHeaders({ xMoz: 'prefetch' }))).toBeUndefined();
  });
});

describe('factsOf', () => {
  it('reads the request flags, the route, the locale, the status, the content type and the seven headers', () => {
    const event = {
      request: new Request('http://localhost/en/questions/q-1', {
        headers: {
          'sec-gpc': '1',
          'sec-fetch-mode': 'navigate',
          'sec-fetch-dest': 'document',
          'sec-purpose': 'prefetch',
          purpose: 'prefetch',
          'x-purpose': 'preview',
          'x-moz': 'prefetch'
        }
      }),
      isDataRequest: false,
      isSubRequest: false,
      isRemoteRequest: false,
      route: { id: ROUTE.Question },
      params: { questionId: QUESTION_ID },
      locals: { currentLocale: 'fi' }
    } as unknown as RequestEvent;
    const response = new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });

    expect(factsOf(event, response)).toStrictEqual({
      method: 'GET',
      isDataRequest: false,
      isSubRequest: false,
      isRemoteRequest: false,
      routeId: ROUTE.Question,
      params: { questionId: QUESTION_ID },
      locale: 'fi',
      status: 200,
      contentType: 'text/html',
      headers: {
        secGpc: '1',
        secFetchMode: 'navigate',
        secFetchDest: 'document',
        secPurpose: 'prefetch',
        purpose: 'prefetch',
        xPurpose: 'preview',
        xMoz: 'prefetch'
      }
    });
  });
});

describe('createServerPageviewHandle', () => {
  /** A request event of a counted document load, for `routeId`. */
  function documentEvent(routeId: string): RequestEvent {
    return {
      request: new Request('http://localhost/', {
        headers: { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }
      }),
      isDataRequest: false,
      isSubRequest: false,
      isRemoteRequest: false,
      route: { id: routeId },
      params: {},
      locals: { currentLocale: 'en' }
    } as unknown as RequestEvent;
  }

  /** A fresh 200 HTML response. */
  function htmlResponse(): Response {
    return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }

  /** Let every pending microtask and timer callback run. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('returns the resolved response unchanged, before the voter-open check settles', async () => {
    const add = vi.fn<(key: PageviewKey) => void>();
    const pending: { open?: (value: boolean) => void } = {};
    const voterAppOpen = vi.fn(() => new Promise<boolean>((resolve) => (pending.open = resolve)));
    const handle = createServerPageviewHandle({ active: () => true, voterAppOpen, add });
    const response = htmlResponse();

    const returned = await handle({ event: documentEvent(ROUTE.Home), resolve: () => Promise.resolve(response) });

    expect(returned).toBe(response);
    expect(add).not.toHaveBeenCalled();
    pending.open?.(true);
    await settle();
    expect(add).toHaveBeenCalledWith({ app: 'voter', routeId: ROUTE.Home, locale: 'en', params: {} });
  });

  it('adds nothing and asks nothing while inactive', async () => {
    const add = vi.fn();
    const voterAppOpen = vi.fn(() => Promise.resolve(true));
    const handle = createServerPageviewHandle({ active: () => false, voterAppOpen, add });

    await handle({ event: documentEvent(ROUTE.Home), resolve: () => Promise.resolve(htmlResponse()) });
    await settle();

    expect(add).not.toHaveBeenCalled();
    expect(voterAppOpen).not.toHaveBeenCalled();
  });

  it('adds nothing for a voter route while the voter app is closed', async () => {
    const add = vi.fn();
    const handle = createServerPageviewHandle({ active: () => true, voterAppOpen: () => Promise.resolve(false), add });

    await handle({ event: documentEvent(ROUTE.Home), resolve: () => Promise.resolve(htmlResponse()) });
    await settle();

    expect(add).not.toHaveBeenCalled();
  });

  it('adds nothing for a voter route when the voter-open check rejects', async () => {
    const add = vi.fn();
    const handle = createServerPageviewHandle({
      active: () => true,
      voterAppOpen: () => Promise.reject(new Error('lookup failed')),
      add
    });

    await handle({ event: documentEvent(ROUTE.Home), resolve: () => Promise.resolve(htmlResponse()) });
    await settle();

    expect(add).not.toHaveBeenCalled();
  });

  it('adds an admin load without asking whether the voter app is open', async () => {
    const add = vi.fn();
    const voterAppOpen = vi.fn(() => Promise.resolve(false));
    const handle = createServerPageviewHandle({ active: () => true, voterAppOpen, add });

    await handle({ event: documentEvent(ADMIN_PROT), resolve: () => Promise.resolve(htmlResponse()) });
    await settle();

    expect(voterAppOpen).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith({ app: 'admin', routeId: ADMIN_PROT, locale: 'en', params: {} });
  });

  it('asks nothing for a request that is not counted', async () => {
    const add = vi.fn();
    const voterAppOpen = vi.fn(() => Promise.resolve(true));
    const handle = createServerPageviewHandle({ active: () => true, voterAppOpen, add });

    await handle({
      event: documentEvent(ROUTE.Home),
      resolve: () => Promise.resolve(new Response(null, { status: 302 }))
    });
    await settle();

    expect(voterAppOpen).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });
});
