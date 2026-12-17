import { describe, expect, it, vi } from 'vitest';
import {
  invokeWithEdgeRuntimeRetry,
  isEdgeRuntimeRefusal,
  isEdgeRuntimeRefusalError,
  isEdgeRuntimeRefusalResponse
} from './edgeRuntimeRefusal';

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

describe('isEdgeRuntimeRefusalError', () => {
  const REFUSAL = { code: 'Internal Server Error', message: 'Request failed due to an internal server error' };

  it('reads the response an invoke error keeps as its context', async () => {
    expect(await isEdgeRuntimeRefusalError({ context: jsonResponse(500, REFUSAL) })).toBe(true);
  });

  it.each([
    ['no context', { message: 'x' }],
    ['a context that is not a response', { context: new Error('down') }],
    ['null', null],
    ['a string', 'failed']
  ])('is false for an error with %s', async (_name, error) => {
    expect(await isEdgeRuntimeRefusalError(error)).toBe(false);
  });
});

/** The answer `functions.invoke` gives for a worker that failed to boot. */
function refused() {
  return {
    data: null,
    error: { context: jsonResponse(503, { code: 'BOOT_ERROR', message: 'Worker failed to boot (please check logs)' }) }
  };
}

describe('invokeWithEdgeRuntimeRetry', () => {
  it('makes a successful call once', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: 1, error: null });
    await expect(invokeWithEdgeRuntimeRetry(invoke)).resolves.toEqual({ data: 1, error: null });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('makes a refused call once more and returns the second answer, whatever it is', async () => {
    const second = refused();
    const invoke = vi.fn().mockResolvedValueOnce(refused()).mockResolvedValueOnce(second);
    await expect(invokeWithEdgeRuntimeRetry(invoke)).resolves.toBe(second);
    expect(invoke).toHaveBeenCalledTimes(2);
  });
});
