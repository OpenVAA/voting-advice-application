/**
 * The same-origin JSON guard: its two header checks, and the preamble every same-origin JSON endpoint runs before its own parse.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { isJsonRequest, isSameOriginRequest, readSameOriginJson } from './sameOriginJson';

const OWN_ORIGIN = 'https://vaa.example.org';

/** The byte cap the preamble cases read with. */
const CAP = 64;

/** A JSON body well within {@link CAP}. */
const SMALL_BODY = { kind: 'error' };

/**
 * A POST to the server. It is same-origin and JSON unless the headers say otherwise; a header given as `undefined` is left out.
 *
 * @param body - A value sent as JSON, or a string sent as it is.
 * @param headers - Headers added to, or removed from, the defaults.
 */
function post(body: unknown, headers: Record<string, string | undefined> = {}): Request {
  const merged = new Headers();
  const all: Record<string, string | undefined> = {
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
    ...headers
  };
  for (const [name, value] of Object.entries(all)) if (value !== undefined) merged.set(name, value);
  return new Request(`${OWN_ORIGIN}/api/endpoint`, {
    method: 'POST',
    headers: merged,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

describe('isSameOriginRequest', () => {
  it.each([
    ['Sec-Fetch-Site same-origin alone', { 'sec-fetch-site': 'same-origin' }, true],
    [
      'Sec-Fetch-Site same-origin with a foreign Origin',
      { 'sec-fetch-site': 'same-origin', origin: 'https://evil.example' },
      true
    ],
    ['Sec-Fetch-Site same-site with the own Origin', { 'sec-fetch-site': 'same-site', origin: OWN_ORIGIN }, false],
    ['Sec-Fetch-Site cross-site', { 'sec-fetch-site': 'cross-site' }, false],
    ['the own Origin without Sec-Fetch-Site', { origin: OWN_ORIGIN }, true],
    ['a foreign Origin without Sec-Fetch-Site', { origin: 'https://evil.example' }, false],
    ['neither header', {}, false]
  ])('%s → %s', (_, headers, expected) => {
    expect(isSameOriginRequest(new Headers(headers), OWN_ORIGIN)).toBe(expected);
  });
});

describe('isJsonRequest', () => {
  it.each([
    ['application/json', true],
    ['application/json; charset=utf-8', true],
    ['  Application/JSON ;charset=utf-8', true],
    ['text/plain', false],
    ['application/json-patch+json', false],
    ['', false]
  ])('Content-Type %j → %s', (contentType, expected) => {
    expect(isJsonRequest(new Headers({ 'content-type': contentType }))).toBe(expected);
  });

  it('is false without Content-Type', () => {
    expect(isJsonRequest(new Headers())).toBe(false);
  });
});

describe('readSameOriginJson', () => {
  it('returns the parsed JSON of a same-origin JSON request within the cap', async () => {
    expect(await readSameOriginJson(post(SMALL_BODY), OWN_ORIGIN, CAP)).toEqual({ json: SMALL_BODY });
  });

  it.each([
    ['Sec-Fetch-Site same-origin with another Origin', { origin: 'https://evil.example' }, undefined],
    ['Sec-Fetch-Site cross-site', { 'sec-fetch-site': 'cross-site' }, 403],
    ['Sec-Fetch-Site same-site', { 'sec-fetch-site': 'same-site' }, 403],
    ['Sec-Fetch-Site none', { 'sec-fetch-site': 'none' }, 403],
    ['Sec-Fetch-Site cross-site with the own Origin', { 'sec-fetch-site': 'cross-site', origin: OWN_ORIGIN }, 403],
    ['no Sec-Fetch-Site and the own Origin', { 'sec-fetch-site': undefined, origin: OWN_ORIGIN }, undefined],
    ['no Sec-Fetch-Site and another Origin', { 'sec-fetch-site': undefined, origin: 'https://evil.example' }, 403],
    ['no Sec-Fetch-Site and Origin null', { 'sec-fetch-site': undefined, origin: 'null' }, 403],
    ['neither header', { 'sec-fetch-site': undefined }, 403]
  ] as const)('%s → %s', async (_, headers, expected) => {
    const result = await readSameOriginJson(post(SMALL_BODY, headers), OWN_ORIGIN, CAP);
    expect(result).toEqual(expected === undefined ? { json: SMALL_BODY } : { status: expected });
  });

  it('answers 415 for a body that is not JSON by its content type, and when the content type is missing', async () => {
    expect(await readSameOriginJson(post(SMALL_BODY, { 'content-type': 'text/plain' }), OWN_ORIGIN, CAP)).toEqual({
      status: 415
    });
    const request = new Request(`${OWN_ORIGIN}/api/endpoint`, {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin' },
      body: new TextEncoder().encode(JSON.stringify(SMALL_BODY))
    });
    expect(request.headers.get('content-type')).toBeNull();
    expect(await readSameOriginJson(request, OWN_ORIGIN, CAP)).toEqual({ status: 415 });
  });

  it('accepts the JSON media type with parameters and in another case', async () => {
    for (const contentType of ['application/json; charset=utf-8', 'Application/JSON'])
      expect(await readSameOriginJson(post(SMALL_BODY, { 'content-type': contentType }), OWN_ORIGIN, CAP)).toEqual({
        json: SMALL_BODY
      });
  });

  it('runs the checks in order: a cross-site request that is not JSON answers 403', async () => {
    const request = post(SMALL_BODY, { 'sec-fetch-site': 'cross-site', 'content-type': 'text/plain' });
    expect(await readSameOriginJson(request, OWN_ORIGIN, CAP)).toEqual({ status: 403 });
  });

  it('answers 413 for a declared length above the cap, without reading the body', async () => {
    const request = post(SMALL_BODY, { 'content-length': String(CAP + 1) });
    expect(request.headers.get('content-length')).toBe(String(CAP + 1));
    expect(await readSameOriginJson(request, OWN_ORIGIN, CAP)).toEqual({ status: 413 });
    expect(request.bodyUsed).toBe(false);
  });

  it('answers 413 for a body longer than the cap that declares no length', async () => {
    const request = post({ padding: 'a'.repeat(CAP) });
    expect(request.headers.get('content-length')).toBeNull();
    expect(await readSameOriginJson(request, OWN_ORIGIN, CAP)).toEqual({ status: 413 });
  });

  it('counts the cap in bytes, not characters', async () => {
    const characters = Math.ceil(CAP / 2);
    expect(characters).toBeLessThan(CAP);
    expect(await readSameOriginJson(post({ padding: 'ä'.repeat(characters) }), OWN_ORIGIN, CAP)).toEqual({
      status: 413
    });
  });

  it('answers 400 for a body that is not JSON', async () => {
    expect(await readSameOriginJson(post('{"kind": '), OWN_ORIGIN, CAP)).toEqual({ status: 400 });
  });

  it('answers 400 for a body that cannot be read', async () => {
    const failing = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error('the body broke'));
      }
    });
    const request = new Request(`${OWN_ORIGIN}/api/endpoint`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
      body: failing,
      duplex: 'half'
    } as RequestInit);
    expect(await readSameOriginJson(request, OWN_ORIGIN, CAP)).toEqual({ status: 400 });
  });
});
