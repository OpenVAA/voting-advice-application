/**
 * The viewer-request function of the frontend-service module, `infra/modules/frontend-service/viewer-host.js`, run under Node on events of the CloudFront Functions viewer-request shape.
 *
 * The module deploys that file's bytes as the function's code, so the handler tested here is the one the distribution runs. The function has no module syntax: CloudFront calls its top-level `handler`, and {@link loadHandler} reaches the same function by evaluating the source.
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

/** The module's file that declares the function and the distribution. */
const EDGE_FILE = join(HERE, '../modules/frontend-service/edge.tf');

/** The module's file that declares the ECS service. */
const SERVICE_FILE = join(HERE, '../modules/frontend-service/service.tf');

const handler = loadHandler(readFileSync(FUNCTION_FILE, 'utf8'));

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

describe('the service that reads the header', () => {
  it('is updated only after the distribution, which carries the function, has deployed', () => {
    const service = /^resource "aws_ecs_service" "app" \{\n[\s\S]*?^\}/m.exec(readFileSync(SERVICE_FILE, 'utf8'))?.[0];
    const dependsOn = /^ {2}depends_on = \[([^\]]*)\]/m.exec(service ?? '')?.[1];
    expect(dependsOn).toContain('aws_cloudfront_distribution.this');
  });
});

describe('unsetting the tenant zone', () => {
  it('deletes the function only after the distribution has let go of it', () => {
    const edge = readFileSync(EDGE_FILE, 'utf8');
    const viewerHost = /^resource "aws_cloudfront_function" "viewer_host" \{\n[\s\S]*?^\}/m.exec(edge)?.[0];
    expect(viewerHost, 'edge.tf declares the function').toBeDefined();
    expect(viewerHost, 'CloudFront refuses to delete a function in use').toMatch(
      /^ {2}lifecycle \{\n {4}create_before_destroy = true\n {2}\}/m
    );
  });
});
