/**
 * The address every Command of the Admin App is posted to: the admin gate runs before the body is read, and the answer has the result's own status.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireAdminAction: vi.fn(),
  createAdminWriter: vi.fn(),
  deleteQuestionCategory: vi.fn()
}));
vi.mock('#lib/server/admin/requireAdminAction.ts', () => ({ requireAdminAction: mocks.requireAdminAction }));
vi.mock('#lib/api/adminWriter.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createAdminWriter: mocks.createAdminWriter
}));

const { fail } = await import('@sveltejs/kit');
const { POST } = await import('./+server');

const ID = '11111111-1111-4111-8111-111111111111';
const url = new URL('http://localhost/api/admin/commands/deleteQuestionCategory');

async function post(command: string, body: unknown) {
  const request = new Request(url, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' }
  });
  const event = { fetch, locals: {}, params: { command }, request, url };
  const response = await POST(event as unknown as Parameters<typeof POST>[0]);
  return { request, status: response.status, body: await response.json() };
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.createAdminWriter.mockReturnValue({ deleteQuestionCategory: mocks.deleteQuestionCategory });
});

describe('POST a Command', () => {
  it('runs it as the caller and answers its result', async () => {
    mocks.deleteQuestionCategory.mockResolvedValue({ type: 'deleted' });
    expect(await post('deleteQuestionCategory', { id: ID })).toMatchObject({
      status: 200,
      body: { type: 'success', status: 200, data: { notice: 'categoryDeleted' } }
    });
    expect(mocks.createAdminWriter).toHaveBeenCalledWith(expect.objectContaining({ locals: {} }));
  });

  it('answers a refusal with its own status', async () => {
    mocks.deleteQuestionCategory.mockResolvedValue({ type: 'not-found' });
    expect(await post('deleteQuestionCategory', { id: ID })).toMatchObject({ status: 404, body: { type: 'failure' } });
    expect(await post('deleteQuestionCategory', { id: 'x' })).toMatchObject({ status: 400, body: { type: 'failure' } });
  });

  it('answers the gate’s refusal before it reads the body or makes a writer', async () => {
    mocks.requireAdminAction.mockResolvedValue(fail(403, { type: 'error' }));
    const { request, ...answer } = await post('deleteQuestionCategory', { id: ID });
    expect(answer).toMatchObject({ status: 403, body: { type: 'failure', status: 403 } });
    expect(request.bodyUsed).toBe(false);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it.each(['nothing', 'toString', '__proto__'])('answers 404 for %s', async (name) => {
    expect(await post(name, {})).toMatchObject({ status: 404 });
    expect(mocks.requireAdminAction).not.toHaveBeenCalled();
  });
});
