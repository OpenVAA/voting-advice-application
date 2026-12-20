/**
 * Tests for the signed, expiring OIDC state: the round trip, every forgery and malformed claim it refuses, its expiry and the empty secret.
 *
 * @vitest-environment node
 */

import { hkdfSync } from 'node:crypto';
import * as jose from 'jose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signOidcState, verifyOidcState } from './oidcState';

const SECRET = 'test-identity-callback-secret';
const ORIGIN = 'https://t.example.org';
const PROJECT_ID = '0b4f6a1e-2c3d-4e5f-8a9b-0c1d2e3f4a5b';
const CLAIMS = { origin: ORIGIN, projectId: PROJECT_ID };

/** The key the module derives from a secret, rebuilt here so a test can sign a token of its own with it. */
function derivedKey(secret: string): Uint8Array {
  return new Uint8Array(hkdfSync('sha256', secret, 'openvaa', 'oidc-state/v1', 32));
}

/** A well-formed payload, with `overrides` applied and any key set to `undefined` removed. */
function payload(overrides: Record<string, unknown> = {}): jose.JWTPayload {
  const base: Record<string, unknown> = { v: 1, o: ORIGIN, p: PROJECT_ID, f: 'AAAAAAAAAAAAAAAAAAAAAA', ...overrides };
  return Object.fromEntries(Object.entries(base).filter(([, value]) => value !== undefined));
}

/** Sign a payload as the module would, but with a chosen key and algorithm. */
async function signWith(body: jose.JWTPayload, key: Uint8Array | CryptoKey, alg = 'HS256'): Promise<string> {
  return new jose.SignJWT(body).setProtectedHeader({ alg }).setIssuedAt().setExpirationTime('600s').sign(key);
}

/** Replace one character of a string at an index with a different base64url character. */
function changeCharAt(value: string, index: number): string {
  const replacement = value[index] === 'A' ? 'B' : 'A';
  return `${value.slice(0, index)}${replacement}${value.slice(index + 1)}`;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('signOidcState and verifyOidcState', () => {
  it('round-trips the origin and the project with a fresh 22-character flow id', async () => {
    const state = await signOidcState(SECRET, CLAIMS);
    const result = await verifyOidcState(SECRET, state);
    expect(result).toEqual({
      ok: true,
      claims: { origin: ORIGIN, projectId: PROJECT_ID, flowId: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/) },
      expired: false
    });
  });

  it('signs a compact HS256 JWS whose payload is v, o, p, f, iat and exp, living 600 seconds', async () => {
    const state = await signOidcState(SECRET, CLAIMS);
    expect(jose.decodeProtectedHeader(state)).toEqual({ alg: 'HS256' });
    const claims = jose.decodeJwt(state);
    expect(Object.keys(claims).sort()).toEqual(['exp', 'f', 'iat', 'o', 'p', 'v']);
    expect(claims).toMatchObject({ v: 1, o: ORIGIN, p: PROJECT_ID });
    expect((claims.exp ?? 0) - (claims.iat ?? 0)).toBe(600);
  });

  it('gives two signatures of the same claims different flow ids', async () => {
    const first = jose.decodeJwt(await signOidcState(SECRET, CLAIMS));
    const second = jose.decodeJwt(await signOidcState(SECRET, CLAIMS));
    expect(first.f).not.toBe(second.f);
  });

  it('accepts a token the test signs itself with the derived key, so the key derivation is the documented one', async () => {
    const state = await signWith(payload(), derivedKey(SECRET));
    expect(await verifyOidcState(SECRET, state)).toMatchObject({ ok: true, expired: false });
  });
});

describe('verifyOidcState refuses', () => {
  it('a state with one payload character changed', async () => {
    const state = await signOidcState(SECRET, CLAIMS);
    const [header, body, signature] = state.split('.');
    const tampered = `${header}.${changeCharAt(body, 10)}.${signature}`;
    expect(await verifyOidcState(SECRET, tampered)).toEqual({ ok: false });
  });

  it('a state with one signature character changed', async () => {
    const state = await signOidcState(SECRET, CLAIMS);
    const [header, body, signature] = state.split('.');
    const tampered = `${header}.${body}.${changeCharAt(signature, 5)}`;
    expect(await verifyOidcState(SECRET, tampered)).toEqual({ ok: false });
  });

  it('a state whose header names `none`, with an empty signature', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const body = Buffer.from(JSON.stringify(payload({ iat: now, exp: now + 600 }))).toString('base64url');
    expect(await verifyOidcState(SECRET, `${header}.${body}.`)).toEqual({ ok: false });
  });

  it('a state signed HS512 with the derived key', async () => {
    const state = await signWith(payload(), derivedKey(SECRET), 'HS512');
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
  });

  it('a state signed RS256', async () => {
    const { privateKey } = await jose.generateKeyPair('RS256');
    const state = await signWith(payload(), privateKey, 'RS256');
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
  });

  it('a state signed with another secret', async () => {
    const state = await signOidcState('another-secret', CLAIMS);
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
  });

  it('a state signed with the raw secret as the key', async () => {
    const state = await signWith(payload(), new TextEncoder().encode(SECRET));
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
  });

  it.each([
    ['without a flow id', { f: undefined }],
    ['with an empty flow id', { f: '' }],
    ['with version 2', { v: 2 }],
    ['without a version', { v: undefined }],
    ['with an origin carrying a path', { o: 'https://t.example.org/path' }],
    ['with an origin carrying a trailing slash', { o: 'https://t.example.org/' }],
    ['with a javascript: origin', { o: 'javascript:alert(1)' }],
    ['with an origin carrying credentials', { o: 'https://user@t.example.org' }],
    ['with an origin carrying a query', { o: 'https://t.example.org?x=1' }],
    ['with an ftp origin', { o: 'ftp://t.example.org' }],
    ['with a non-string origin', { o: 42 }],
    ['with a project that is not a uuid', { p: 'not-a-uuid' }],
    ['with an upper-case project', { p: PROJECT_ID.toUpperCase() }],
    ['without a project', { p: undefined }]
  ])('an authentic state %s', async (_label, overrides) => {
    const state = await signWith(payload(overrides), derivedKey(SECRET));
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
  });

  it('an authentic state without an expiry', async () => {
    const state = await new jose.SignJWT(payload())
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .sign(derivedKey(SECRET));
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
    expect(await verifyOidcState(SECRET, state, { allowExpired: true })).toEqual({ ok: false });
  });

  it.each([
    ['an empty string', ''],
    ['three empty segments', '..'],
    ['a non-string', 42 as unknown as string],
    ['undefined', undefined as unknown as string],
    ['a random word', 'state']
  ])('%s as the state', async (_label, state) => {
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
    expect(await verifyOidcState(SECRET, state, { allowExpired: true })).toEqual({ ok: false });
  });
});

describe('expiry', () => {
  it('accepts the state at 599 seconds and refuses it at 601', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
    const state = await signOidcState(SECRET, CLAIMS);
    vi.setSystemTime(new Date('2026-12-20T12:09:59Z'));
    expect(await verifyOidcState(SECRET, state)).toMatchObject({ ok: true, expired: false });
    vi.setSystemTime(new Date('2026-12-20T12:10:01Z'));
    expect(await verifyOidcState(SECRET, state)).toEqual({ ok: false });
  });

  it('answers an expired, authentic state as expired, with its claims, when expired states are allowed', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
    const state = await signOidcState(SECRET, CLAIMS);
    vi.setSystemTime(new Date('2026-12-20T12:10:01Z'));
    expect(await verifyOidcState(SECRET, state, { allowExpired: true })).toEqual({
      ok: true,
      claims: { origin: ORIGIN, projectId: PROJECT_ID, flowId: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/) },
      expired: true
    });
  });

  it('still refuses a tampered expired state when expired states are allowed', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
    const state = await signOidcState(SECRET, CLAIMS);
    vi.setSystemTime(new Date('2026-12-20T12:10:01Z'));
    const [header, body, signature] = state.split('.');
    expect(
      await verifyOidcState(SECRET, `${header}.${changeCharAt(body, 10)}.${signature}`, { allowExpired: true })
    ).toEqual({
      ok: false
    });
    expect(
      await verifyOidcState(SECRET, `${header}.${body}.${changeCharAt(signature, 5)}`, { allowExpired: true })
    ).toEqual({
      ok: false
    });
    expect(await verifyOidcState('another-secret', state, { allowExpired: true })).toEqual({ ok: false });
  });

  it('still refuses a malformed claim in an expired, authentic state when expired states are allowed', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T12:00:00Z') });
    const state = await signWith(payload({ o: 'javascript:alert(1)' }), derivedKey(SECRET));
    vi.setSystemTime(new Date('2026-12-20T12:10:01Z'));
    expect(await verifyOidcState(SECRET, state, { allowExpired: true })).toEqual({ ok: false });
  });
});

describe('size', () => {
  it('stays under 600 characters for a 253-character host, and under 300 for a typical one', async () => {
    const longHost = `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`;
    expect(longHost).toHaveLength(253);
    const longState = await signOidcState(SECRET, { origin: `https://${longHost}`, projectId: PROJECT_ID });
    expect(longState.length).toBeLessThan(600);
    const typicalState = await signOidcState(SECRET, {
      origin: 'https://vaalikone.vaalit.example.fi',
      projectId: PROJECT_ID
    });
    expect(typicalState.length).toBeLessThan(300);
  });
});

describe('the empty secret', () => {
  it.each([
    ['empty', ''],
    ['whitespace only', '   ']
  ])('makes signing throw when %s, naming the variable and not the value', async (_label, secret) => {
    await expect(signOidcState(secret, CLAIMS)).rejects.toThrow(/IDENTITY_CALLBACK_SERVER_SECRET/);
  });

  it.each([
    ['empty', ''],
    ['whitespace only', '  ']
  ])(
    'makes every state, a forgery keyed by the empty secret included, unverifiable when %s',
    async (_label, secret) => {
      const forged = await signWith(payload(), derivedKey(''));
      const forgedWithSecret = await signWith(payload(), derivedKey(secret));
      const genuine = await signOidcState(SECRET, CLAIMS);
      for (const state of [forged, forgedWithSecret, genuine]) {
        expect(await verifyOidcState(secret, state)).toEqual({ ok: false });
        expect(await verifyOidcState(secret, state, { allowExpired: true })).toEqual({ ok: false });
      }
    }
  );

  it('refuses claims that are not a bare origin and a canonical project when signing', async () => {
    await expect(
      signOidcState(SECRET, { origin: 'https://t.example.org/path', projectId: PROJECT_ID })
    ).rejects.toThrow();
    await expect(signOidcState(SECRET, { origin: ORIGIN, projectId: 'not-a-uuid' })).rejects.toThrow();
  });
});
