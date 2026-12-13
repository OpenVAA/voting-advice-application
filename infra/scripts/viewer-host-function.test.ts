/**
 * The viewer-request function of the frontend-service module, `infra/modules/frontend-service/viewer-host.js`, run under Node on events of the CloudFront Functions viewer-request shape.
 *
 * The module deploys that file's bytes as the function's code, so the handler tested here is the one the distribution runs. The function has no module syntax: CloudFront calls its top-level `handler`, and {@link loadHandler} reaches the same function by evaluating the source.
 *
 * The control cases run a planted variant that writes the header only when the viewer sent none, and show that the assertions on the real function tell the two apart.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const FUNCTION_FILE = join(HERE, '../modules/frontend-service/viewer-host.js');

/** One header of a CloudFront Functions event: the value, and the further values when the header was sent more than once. */
interface HeaderEntry {
  value: string;
  multiValue?: Array<{ value: string }>;
}

/** The request of a viewer-request event, as far as the function reads or writes it. Header names are lower case. */
interface ViewerRequest {
  method: string;
  uri: string;
  headers: Record<string, HeaderEntry>;
}

interface ViewerRequestEvent {
  request: ViewerRequest;
}

type Handler = (event: ViewerRequestEvent) => ViewerRequest;

/**
 * Evaluates the source of a CloudFront Function and returns its top-level `handler`.
 *
 * @param code - The function's source, which declares `handler` and exports nothing.
 * @returns The handler the runtime would call.
 */
function loadHandler(code: string): Handler {
  const build = new Function(`${code}; return handler;`) as () => Handler;
  return build();
}

/** A variant that keeps whatever `x-forwarded-host` the viewer sent, which is the fault the function must not have. */
const SET_ONLY_IF_ABSENT = `
function handler(event) {
  var request = event.request;
  var host = request.headers.host;
  if (!request.headers['x-forwarded-host'] && host && host.value) {
    request.headers['x-forwarded-host'] = { value: host.value };
  }
  return request;
}
`;

const handler = loadHandler(readFileSync(FUNCTION_FILE, 'utf8'));
const plantedVariant = loadHandler(SET_ONLY_IF_ABSENT);

function event(headers: Record<string, HeaderEntry>): ViewerRequestEvent {
  return { request: { method: 'GET', uri: '/', headers } };
}

/** A request for `tenant.example` whose viewer names another host in `x-forwarded-host`. */
function spoofedEvent(): ViewerRequestEvent {
  return event({ host: { value: 'tenant.example' }, 'x-forwarded-host': { value: 'evil.example' } });
}

/** The same, with the viewer's header sent twice. */
function spoofedMultiValueEvent(): ViewerRequestEvent {
  return event({
    host: { value: 'tenant.example' },
    'x-forwarded-host': {
      value: 'evil.example',
      multiValue: [{ value: 'evil.example' }, { value: 'other.example' }]
    }
  });
}

describe('viewer-host.js', () => {
  it('replaces a viewer-sent x-forwarded-host with the viewer host', () => {
    const request = handler(spoofedEvent());
    expect(request.headers['x-forwarded-host']).toStrictEqual({ value: 'tenant.example' });
  });

  it('leaves no viewer value and no multiValue list of a header sent more than once', () => {
    const request = handler(spoofedMultiValueEvent());
    expect(request.headers['x-forwarded-host']).toStrictEqual({ value: 'tenant.example' });
    expect(JSON.stringify(request.headers)).not.toContain('evil.example');
    expect(JSON.stringify(request.headers)).not.toContain('other.example');
  });

  it('adds the header to a request that has none', () => {
    const request = handler(event({ host: { value: 'tenant.example' } }));
    expect(request.headers['x-forwarded-host']).toStrictEqual({ value: 'tenant.example' });
  });

  it.each([
    ['no host header', {}],
    ['an empty host value', { host: { value: '' } }]
  ])('leaves no x-forwarded-host on a request with %s, whatever the viewer sent', (_, hostHeaders) => {
    const request = handler(event({ ...hostHeaders, 'x-forwarded-host': { value: 'evil.example' } }));
    expect('x-forwarded-host' in request.headers).toBe(false);
  });

  it('returns the request itself with every other header untouched', () => {
    const sent = event({
      host: { value: 'tenant.example' },
      cookie: { value: 'a=1', multiValue: [{ value: 'a=1' }, { value: 'b=2' }] },
      'accept-language': { value: 'fi' },
      'x-forwarded-host': { value: 'evil.example' }
    });
    const others = structuredClone({
      host: sent.request.headers.host,
      cookie: sent.request.headers.cookie,
      'accept-language': sent.request.headers['accept-language']
    });
    const request = handler(sent);
    expect(request).toBe(sent.request);
    expect(request.method).toBe('GET');
    expect(request.uri).toBe('/');
    const { 'x-forwarded-host': forwardedHost, ...rest } = request.headers;
    expect(forwardedHost).toStrictEqual({ value: 'tenant.example' });
    expect(rest).toStrictEqual(others);
  });
});

describe('control: a variant that sets the header only when it is absent', () => {
  it('keeps a viewer-sent x-forwarded-host, so the assertion above fails on it', () => {
    const request = plantedVariant(spoofedEvent());
    expect(request.headers['x-forwarded-host']).not.toStrictEqual({ value: 'tenant.example' });
    expect(request.headers['x-forwarded-host'].value).toBe('evil.example');
  });

  it('keeps a viewer-sent multiValue list, so the assertion above fails on it', () => {
    const request = plantedVariant(spoofedMultiValueEvent());
    expect(request.headers['x-forwarded-host']).not.toStrictEqual({ value: 'tenant.example' });
    expect(JSON.stringify(request.headers)).toContain('other.example');
  });

  it('still adds the header to a request that has none, so it differs only for a viewer-sent value', () => {
    const request = plantedVariant(event({ host: { value: 'tenant.example' } }));
    expect(request.headers['x-forwarded-host']).toStrictEqual({ value: 'tenant.example' });
  });
});
