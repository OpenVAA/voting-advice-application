// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { securityHeaders, securityHeadersHandle } from './securityHeaders';
import type { RequestEvent } from '@sveltejs/kit';

const SUPABASE = 'https://abc.supabase.co';
const KIT_POLICY =
  "default-src 'self'; connect-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'nonce-x'";

function headersOf(path: string, headers: Record<string, string> = {}, supabaseUrl = SUPABASE) {
  return new Map(
    securityHeaders({ url: new URL(`https://vaa.example${path}`), headers: new Headers(headers), supabaseUrl })
  );
}

describe('securityHeaders', () => {
  it('sets nosniff, the referrer policy and a year of HSTS on an https response', () => {
    const out = headersOf('/');
    expect(out.get('x-content-type-options')).toBe('nosniff');
    expect(out.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(out.get('strict-transport-security')).toBe('max-age=31536000');
  });

  it('sets no HSTS on a plain http response', () => {
    const out = new Map(
      securityHeaders({ url: new URL('http://localhost:5173/'), headers: new Headers(), supabaseUrl: SUPABASE })
    );
    expect(out.has('strict-transport-security')).toBe(false);
  });

  it('adds the character set to an HTML content type that has none, and leaves any other alone', () => {
    expect(headersOf('/', { 'content-type': 'text/html' }).get('content-type')).toBe('text/html; charset=utf-8');
    expect(headersOf('/', { 'content-type': 'text/html; charset=utf-8' }).has('content-type')).toBe(false);
    expect(headersOf('/', { 'content-type': 'application/json' }).has('content-type')).toBe(false);
  });

  it('adds the Supabase origin to the directives that load from it, its WebSocket form to connect-src, and neither to any other', () => {
    const policy = headersOf('/', { 'content-security-policy': KIT_POLICY }).get('content-security-policy')!;
    expect(policy).toContain(`connect-src 'self' ${SUPABASE} wss://abc.supabase.co`);
    expect(policy).toContain(`img-src 'self' data: https: ${SUPABASE};`);
    expect(policy).toContain(`style-src 'self' 'unsafe-inline' ${SUPABASE};`);
    expect(policy).toContain("script-src 'self' 'nonce-x'");
    expect(policy).toContain("default-src 'self';");
    expect(policy).not.toContain('frame-ancestors');
  });

  it('leaves the policy as it is when the Supabase address is not a URL', () => {
    expect(headersOf('/', { 'content-security-policy': KIT_POLICY }, '').get('content-security-policy')).toBe(
      KIT_POLICY
    );
  });

  it.each(['/admin', '/admin/x', '/contestant/login', '/fi/contestant', '/api/oidc/callback', '/auth/confirm'])(
    'forbids framing %s, with or without a policy of the page',
    (path) => {
      const bare = headersOf(path);
      expect(bare.get('content-security-policy')).toBe("frame-ancestors 'none'");
      expect(bare.get('x-frame-options')).toBe('DENY');
      const withPolicy = headersOf(path, { 'content-security-policy': `${KIT_POLICY}; frame-ancestors 'self'` });
      expect(withPolicy.get('content-security-policy')).toMatch(/; frame-ancestors 'none'$/);
      expect(withPolicy.get('content-security-policy')).not.toContain("frame-ancestors 'self'");
    }
  );

  it.each(['/admin/x', '/contestant/profile', '/api/ext/x', '/auth/confirm'])(
    'forbids storing %s, unless the response states its own caching',
    (path) => {
      expect(headersOf(path).get('cache-control')).toBe('no-store');
      expect(headersOf(path, { 'cache-control': 'public, max-age=60' }).has('cache-control')).toBe(false);
    }
  );

  it.each(['/', '/results', '/fi/questions', '/administration', '/contestants'])('leaves %s frameable', (path) => {
    const out = headersOf(path);
    expect(out.has('cache-control')).toBe(false);
    expect(out.has('x-frame-options')).toBe(false);
    expect(out.has('content-security-policy')).toBe(false);
  });
});

describe('securityHeadersHandle', () => {
  const event = { url: new URL('https://vaa.example/admin') } as RequestEvent;

  it('sets the headers on the response', async () => {
    const handle = securityHeadersHandle(() => SUPABASE);
    const response = await handle({ event, resolve: async () => new Response('x') });
    expect(response.headers.get('x-frame-options')).toBe('DENY');
  });

  it('answers a response with immutable headers as a copy that carries them, keeping its status and location', async () => {
    const handle = securityHeadersHandle(() => SUPABASE);
    const response = await handle({
      event,
      resolve: async () => Response.redirect('https://vaa.example/admin/login', 303)
    });
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('https://vaa.example/admin/login');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
