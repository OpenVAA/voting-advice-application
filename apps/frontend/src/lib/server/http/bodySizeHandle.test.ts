/**
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { UNIVERSAL_API_ROUTES } from '#lib/api/base/universalApiRoutes.ts';
import { BODY_SIZE_CAP } from './bodySizeCap';
import { bodySizeHandle } from './bodySizeHandle';
import type { RequestEvent } from '@sveltejs/kit';

function eventFor(
  path: string,
  routeId: string | null,
  request: Request,
  params: Record<string, string> = {}
): RequestEvent {
  return { url: new URL(path, 'http://localhost'), route: { id: routeId }, params, request } as unknown as RequestEvent;
}

/** The outcome of an oversized call of a Command, by default on the route of the Commands. */
function handleOversized(command: string, routeId: string = UNIVERSAL_API_ROUTES.adminCommand) {
  const path = `/api/admin/commands/${command}`;
  return handle(eventFor(path, routeId, post(path, oversized), { command }));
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

  it.each([
    'checkImport',
    'commitImport',
    'saveRow',
    'saveFont',
    'saveBrandingImage',
    'savePageHero',
    'savePartnerLogo'
  ])('passes an oversized %s, a Command marked large', async (command) => {
    expect(await handleOversized(command)).toEqual({ status: 200, resolved: true });
  });

  it.each(['saveColors', 'reorderQuestions', 'noSuchCommand', 'toString'])('caps %s', async (command) => {
    expect(await handleOversized(command)).toEqual({ status: 413, resolved: false });
  });

  it('knows the Commands of the Contestant App by their own route', async () => {
    const { adminCommand, contestantAppCommand } = UNIVERSAL_API_ROUTES;
    expect(await handleOversized('updateAnswers', contestantAppCommand)).toMatchObject({ status: 200 });
    expect(await handleOversized('setEntityNominations', contestantAppCommand)).toMatchObject({ status: 413 });
    expect(await handleOversized('updateAnswers', adminCommand)).toMatchObject({ status: 413 });
  });

  it('caps another route whose parameter names a large Command', async () => {
    expect((await handleOversized('commitImport', '/api/ext/[command]')).status).toBe(413);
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
