import { describe, expect, it, vi } from 'vitest';
import { fallback } from './+server';

vi.mock('virtual:openvaa/api-extension', () => ({
  endpoints: Object.assign(Object.create(null), {
    mcp: Object.assign(Object.create(null), {
      GET: () => new Response('got'),
      POST: ({ params }: { params: { extRest: string } }) => new Response(params.extRest)
    })
  })
}));

function call(method: string, extEndpoint: string, extRest = ''): Promise<Response> {
  return fallback({
    request: new Request('https://admin.example.com/', { method }),
    params: { extEndpoint, extRest }
  } as never);
}

describe('the dispatcher of downstream endpoints', () => {
  it('calls the endpoint’s function for the method with the event', async () => {
    expect(await (await call('POST', 'mcp', 'a/b')).text()).toBe('a/b');
  });

  it('answers HEAD by GET', async () => {
    expect((await call('HEAD', 'mcp')).status).toBe(200);
  });

  it('answers 405 with the methods the endpoint has', async () => {
    const response = await call('DELETE', 'mcp');
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET, POST');
  });

  it.each(['other', 'constructor'])('answers 404 for %s', async (name) => {
    await expect(call('GET', name)).rejects.toMatchObject({ status: 404 });
  });
});
