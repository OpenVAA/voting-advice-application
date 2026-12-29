import { beforeEach, describe, expect, it, vi } from 'vitest';
import { unauthorized } from '#lib/server/extension/unauthorized.ts';
import { GET } from './+server';

const { env } = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));
vi.mock('#lib/server/privateEnv.ts', () => ({ env }));
vi.mock('#lib/utils/constants.ts', () => ({ constants: { PUBLIC_SUPABASE_URL: 'https://auth.example.com/' } }));
vi.mock('virtual:openvaa/api-extension', () => ({ endpoints: { mcp: {} } }));

const ROOT = '/.well-known/oauth-protected-resource/';

function read(resource: string) {
  return GET({ params: { resource }, url: new URL(`https://admin.example.com${ROOT}${resource}`) } as never);
}

beforeEach(() => {
  env.CONNECTED_PROGRAMS = 'true';
});

describe('where a program learns how to sign in', () => {
  it('is the address an endpoint’s 401 names, and says who issues its tokens', async () => {
    const refusal = unauthorized({
      params: { extEndpoint: 'mcp' },
      url: new URL('https://admin.example.com/api/ext/mcp/anything')
    });
    expect(refusal.status).toBe(401);
    const address = /^Bearer resource_metadata="(.+)"$/.exec(refusal.headers.get('www-authenticate') ?? '')?.[1];
    expect(address).toBe(`https://admin.example.com${ROOT}api/ext/mcp`);
    expect(await (await read(address!.split(ROOT)[1])).json()).toEqual({
      resource: 'https://admin.example.com/api/ext/mcp',
      authorization_servers: ['https://auth.example.com/auth/v1'],
      bearer_methods_supported: ['header']
    });
  });

  it.each(['', 'mcp', 'api/ext/', 'api/ext/other', 'api/ext/constructor', 'api/ext/mcp/more', 'api/usage'])(
    'is absent for %j',
    (resource) => {
      expect(() => read(resource)).toThrow(expect.objectContaining({ status: 404 }));
    }
  );

  it('is absent, and named by no 401, while programs are switched off', () => {
    env.CONNECTED_PROGRAMS = 'false';
    expect(() => read('api/ext/mcp')).toThrow(expect.objectContaining({ status: 404 }));
    const refusal = unauthorized({ params: { extEndpoint: 'mcp' }, url: new URL('https://admin.example.com/') });
    expect(refusal.headers.get('www-authenticate')).toBe('Bearer');
  });
});
