/**
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { BODY_SIZE_CAP, bodySizeHandle } from './bodySizeHandle';
import type { RequestEvent } from '@sveltejs/kit';

function eventFor(path: string, routeId: string | null, request: Request): RequestEvent {
  return { url: new URL(path, 'http://localhost'), route: { id: routeId }, request } as unknown as RequestEvent;
}

function post(path: string, headers: Record<string, string> = {}, body: BodyInit = 'x'): Request {
  return new Request(new URL(path, 'http://localhost'), { method: 'POST', headers, body });
}

async function handle(event: RequestEvent): Promise<{ status: number; resolved: boolean }> {
  const resolve = vi.fn(async () => new Response('ok'));
  const response = await bodySizeHandle({ event, resolve });
  return { status: response.status, resolved: resolve.mock.calls.length > 0 };
}

const oversized = { 'content-length': String(BODY_SIZE_CAP + 1) };

describe('bodySizeHandle', () => {
  it('answers 413 to a voter POST declared over the cap', async () => {
    const result = await handle(eventFor('/results?/save', '/(voters)/(located)/results', post('/results', oversized)));
    expect(result).toEqual({ status: 413, resolved: false });
  });

  it('passes an oversized commitImport POST on the questions route', async () => {
    const path = '/fi/admin/questions?/commitImport';
    const result = await handle(eventFor(path, '/admin/[[project=uuid]]/(protected)/questions', post(path, oversized)));
    expect(result).toEqual({ status: 200, resolved: true });
  });

  it.each(['contestants', 'alliances', 'factions', 'project-file'])(
    'passes an oversized import on the %s route and caps its other actions',
    async (page) => {
      const routeId = `/admin/[[project=uuid]]/(protected)/${page}`;
      expect((await handle(eventFor('/a?/commitImport', routeId, post('/a', oversized)))).status).toBe(200);
      expect((await handle(eventFor('/a?/other', routeId, post('/a', oversized)))).status).toBe(413);
    }
  );

  it('caps another action of the questions route', async () => {
    const path = '/admin/questions?/reorder';
    const result = await handle(eventFor(path, '/admin/[[project=uuid]]/(protected)/questions', post(path, oversized)));
    expect(result.status).toBe(413);
  });

  it('passes an oversized uploadImage POST on the contestant page route', async () => {
    const path = '/admin/contestants/candidate/00000000-0000-0000-0000-000000000001?/uploadImage';
    const routeId = '/admin/[[project=uuid]]/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]';
    const result = await handle(eventFor(path, routeId, post(path, oversized)));
    expect(result).toEqual({ status: 200, resolved: true });
  });

  it.each([
    'alliances/[id=uuid]',
    'factions/[id=uuid]',
    'contestants/[entityType=servedEntityType]/[entityId=uuid]/edit'
  ])("passes an oversized save POST of an entity's editor, %s, and caps its other actions", async (route) => {
    const routeId = `/admin/[[project=uuid]]/(protected)/${route}`;
    expect((await handle(eventFor('/a?/save', routeId, post('/a', oversized)))).status).toBe(200);
    expect((await handle(eventFor('/a?/delete', routeId, post('/a', oversized)))).status).toBe(413);
  });

  it('passes an oversized uploadPartyImage POST on the pending-tasks route', async () => {
    const path = '/admin/pending-tasks?/uploadPartyImage';
    const result = await handle(
      eventFor(path, '/admin/[[project=uuid]]/(protected)/pending-tasks', post(path, oversized))
    );
    expect(result).toEqual({ status: 200, resolved: true });
  });

  it('caps another action of the pending-tasks route', async () => {
    const path = '/admin/pending-tasks?/apply';
    const result = await handle(
      eventFor(path, '/admin/[[project=uuid]]/(protected)/pending-tasks', post(path, oversized))
    );
    expect(result.status).toBe(413);
  });

  it.each(['saveFont', 'saveImage', 'savePartnerLogo', 'savePageHero'])(
    'passes an oversized %s POST on the branding route',
    async (action) => {
      const path = `/admin/branding?/${action}`;
      const result = await handle(
        eventFor(path, '/admin/[[project=uuid]]/(protected)/branding', post(path, oversized))
      );
      expect(result).toEqual({ status: 200, resolved: true });
    }
  );

  it('caps an action of the branding route that carries no file', async () => {
    const path = '/admin/branding?/saveColors';
    const result = await handle(eventFor(path, '/admin/[[project=uuid]]/(protected)/branding', post(path, oversized)));
    expect(result.status).toBe(413);
  });

  it('passes a small POST', async () => {
    const result = await handle(
      eventFor('/contestant/login', '/contestant/login', post('/contestant/login', { 'content-length': '1' }))
    );
    expect(result).toEqual({ status: 200, resolved: true });
  });

  it('answers 413 to a chunked POST without a Content-Length', async () => {
    const stream = new ReadableStream({ start: (controller) => controller.close() });
    const request = new Request('http://localhost/api/analytics', {
      method: 'POST',
      body: stream,
      duplex: 'half'
    } as RequestInit);
    expect(request.headers.get('content-length')).toBeNull();
    const result = await handle(eventFor('/api/analytics', '/api/analytics', request));
    expect(result).toEqual({ status: 413, resolved: false });
  });

  it('passes a GET', async () => {
    const request = new Request('http://localhost/', { headers: oversized });
    expect((await handle(eventFor('/', '/(voters)', request))).resolved).toBe(true);
  });
});
