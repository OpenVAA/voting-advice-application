import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS,
  invokeWithEdgeRuntimeRetry,
  isEdgeRuntimeRefusal,
  isEdgeRuntimeRefusalError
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

describe('isEdgeRuntimeRefusalError', () => {
  const REFUSAL = { code: 'Internal Server Error', message: 'Request failed due to an internal server error' };

  it('reads the response an invoke error keeps as its context and leaves its body unread', async () => {
    const context = jsonResponse(500, REFUSAL);

    expect(await isEdgeRuntimeRefusalError({ context })).toBe(true);
    expect(context.bodyUsed).toBe(false);
  });

  it('is false for a body that is not JSON', async () => {
    expect(await isEdgeRuntimeRefusalError({ context: new Response('<html>', { status: 500 }) })).toBe(false);
  });

  it('is false for a status the runtime never refuses with', async () => {
    expect(await isEdgeRuntimeRefusalError({ context: jsonResponse(429, REFUSAL) })).toBe(false);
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
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('makes a successful call once', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: 1, error: null });
    await expect(invokeWithEdgeRuntimeRetry(invoke)).resolves.toEqual({ data: 1, error: null });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('makes a refused call once more and returns the second answer, whatever it is', async () => {
    const second = refused();
    const invoke = vi.fn().mockResolvedValueOnce(refused()).mockResolvedValueOnce(second);
    const answer = invokeWithEdgeRuntimeRetry(invoke);
    await vi.advanceTimersByTimeAsync(EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS);
    await expect(answer).resolves.toBe(second);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["the function's own error", 500, { error: 'internal' }],
    ['a function that failed while it ran', 500, { code: 'WORKER_ERROR' }],
    ['a function stopped at a resource limit', 546, { code: 'WORKER_LIMIT' }]
  ])('makes the call once after %s', async (_name, status, body) => {
    const failed = { data: null, error: { context: jsonResponse(status, body) } };
    const invoke = vi.fn().mockResolvedValue(failed);
    const answer = invokeWithEdgeRuntimeRetry(invoke);
    await vi.runAllTimersAsync();
    await expect(answer).resolves.toBe(failed);
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
