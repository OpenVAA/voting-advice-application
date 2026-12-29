import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCommandCallers, serverTransport } from './commandCallers';
import type { CommandResult } from './command.type';

type Callers = { saveRow: (payload: unknown) => Promise<CommandResult> };

const callers = createCommandCallers<Callers>(serverTransport((name) => `/api/admin/commands/${name}`));

function answer(response: Response | Error) {
  const request = vi.fn(async (_url: string, _init: RequestInit) => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', request);
  return request;
}

afterEach(() => vi.unstubAllGlobals());

describe('a Command called from a page', () => {
  it('is posted under its name and answers the result as given, a failure included', async () => {
    const failure = { type: 'failure', status: 409, data: { type: 'changed' } };
    const request = answer(Response.json(failure, { status: 409 }));
    expect(await callers.saveRow({ id: 'a' })).toEqual(failure);
    expect(request).toHaveBeenCalledExactlyOnceWith('/api/admin/commands/saveRow', {
      method: 'POST',
      body: '{"id":"a"}',
      headers: { 'content-type': 'application/json' }
    });
  });

  it('leaves the content type of a form with files to the browser', async () => {
    const request = answer(Response.json({ type: 'success', status: 200, data: {} }));
    await callers.saveRow({ image: new File(['x'], 'x.png') });
    const [, { body, headers }] = request.mock.calls[0];
    expect(body).toBeInstanceOf(FormData);
    expect(headers).toBeUndefined();
  });

  it.each([
    ['a page of a proxy', new Response('<html>', { status: 502 }), 502],
    ['JSON that is no result', Response.json({ message: 'Too large' }, { status: 413 }), 413],
    ['no answer at all', new Error('offline'), undefined]
  ])('answers an error for %s, and never rejects', async (_what, response, status) => {
    answer(response);
    const code = status ?? 500;
    expect(await callers.saveRow({})).toEqual({
      type: 'error',
      status,
      error: { status: code, message: String(code) }
    });
  });
});
