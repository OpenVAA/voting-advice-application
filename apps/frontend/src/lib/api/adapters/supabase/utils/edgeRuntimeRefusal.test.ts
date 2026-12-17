import { describe, expect, it } from 'vitest';
import { isEdgeRuntimeRefusal, isEdgeRuntimeRefusalResponse } from './edgeRuntimeRefusal';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('isEdgeRuntimeRefusal', () => {
  it.each([
    [500, { code: 'Internal Server Error', message: 'Request failed due to an internal server error' }],
    [503, { code: 'BOOT_ERROR', message: 'Worker failed to boot (please check logs)' }]
  ])('is true for the runtime refusal at %i', (status, body) => {
    expect(isEdgeRuntimeRefusal(status, body)).toBe(true);
  });

  it.each([
    ['a function failure after it ran', 500, { code: 'WORKER_ERROR' }],
    ['a resource limit hit while the function ran', 546, { code: 'WORKER_LIMIT' }],
    ["the function's own internal error", 500, { error: 'internal' }],
    ['a refusal code at another status', 502, { code: 'Internal Server Error' }],
    ['the boot code at 500', 500, { code: 'BOOT_ERROR' }],
    ['a body that is not JSON', 500, undefined],
    ['a null body', 500, null]
  ])('is false for %s', (_name, status, body) => {
    expect(isEdgeRuntimeRefusal(status, body)).toBe(false);
  });
});

describe('isEdgeRuntimeRefusalResponse', () => {
  it('reads the refusal from a response and leaves its body unread', async () => {
    const response = jsonResponse(500, { code: 'Internal Server Error' });

    expect(await isEdgeRuntimeRefusalResponse(response)).toBe(true);
    expect(response.bodyUsed).toBe(false);
  });

  it('is false for a body that is not JSON', async () => {
    expect(await isEdgeRuntimeRefusalResponse(new Response('<html>', { status: 500 }))).toBe(false);
  });

  it('is false for a status the runtime never refuses with', async () => {
    expect(await isEdgeRuntimeRefusalResponse(jsonResponse(429, { code: 'Internal Server Error' }))).toBe(false);
  });
});
