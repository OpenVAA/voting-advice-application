/**
 * The Commands of the Contestant App as the server runs them: each payload is checked, reaches the abstract writer, and the writer's refusals come back as its results.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeCommandBody } from '#lib/commands/commandBody.ts';
import { dataOrThrow } from '#lib/commands/contestant/dataOrThrow.ts';

const { createDataWriter } = vi.hoisted(() => ({ createDataWriter: vi.fn() }));
vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter }));

const { POST } = await import('./+server');

const ID = '11111111-1111-4111-8111-111111111111';
const target = { type: 'candidate', id: ID };
const expectedVersion = '2026-12-01T10:00:00.123456+00:00';

const writer = {
  updateAnswers: vi.fn(),
  updateEntityProperties: vi.fn(),
  setEntityNominations: vi.fn(),
  requestNameChange: vi.fn(),
  acceptTermsOfUse: vi.fn(),
  dismissNotice: vi.fn()
};
const locals = { safeGetSession: vi.fn() };

async function post(command: string, payload: unknown) {
  const body = encodeCommandBody(payload);
  const headers = typeof body === 'string' ? { 'content-type': 'application/json' } : undefined;
  const request = new Request('http://localhost/', { method: 'POST', body, headers });
  const event = { fetch, locals, params: { command }, request };
  const response = await POST(event as unknown as Parameters<typeof POST>[0]);
  return { request, status: response.status, body: await response.json() };
}

beforeEach(() => {
  for (const mock of [...Object.values(writer), createDataWriter, locals.safeGetSession]) mock.mockReset();
  createDataWriter.mockReturnValue(writer);
  locals.safeGetSession.mockResolvedValue({ session: {}, user: { id: ID } });
});

describe('POST a Command of the Contestant App', () => {
  it('saves answers as the user, a file and a removed answer included', async () => {
    const saved = { type: 'saved', answers: {}, version: 'v2' };
    writer.updateAnswers.mockResolvedValue(saved);
    const answers = { [ID]: { value: new File(['x'], 'x.png') }, '22222222-2222-4222-8222-222222222222': null };
    const { status, body } = await post('updateAnswers', { target, answers, expectedVersion });
    expect({ status, body }).toEqual({ status: 200, body: { type: 'success', status: 200, data: saved } });
    expect(createDataWriter).toHaveBeenCalledWith({ fetch, locals });
    const [write] = writer.updateAnswers.mock.calls[0];
    expect(write).toMatchObject({ target, expectedVersion });
    expect(write.answers[ID].value).toBeInstanceOf(File);
    expect(write.answers['22222222-2222-4222-8222-222222222222']).toBeNull();
  });

  it('gives an answer that is a comment alone no value', async () => {
    await post('updateAnswers', { target, answers: { [ID]: { info: { en: 'Why' } } }, expectedVersion });
    expect(writer.updateAnswers.mock.calls[0][0].answers).toEqual({ [ID]: { value: null, info: { en: 'Why' } } });
  });

  it('saves a new image with its file', async () => {
    const file = new File(['x'], 'x.png', { type: 'image/png' });
    await post('updateEntityProperties', { target, properties: { image: { file } }, expectedVersion });
    const [{ properties }] = writer.updateEntityProperties.mock.calls[0];
    expect(properties.image.file).toBeInstanceOf(File);
    expect(Object.keys(properties.image)).toEqual(['file']);
  });

  it.each([
    ['updateEntityProperties', { target, properties: { name: { en: 'A party' } }, expectedVersion }],
    ['updateEntityProperties', { target, properties: { confirmed: true }, expectedVersion }],
    ['updateEntityProperties', { target, properties: { image: { url: 'blob:x' } }, expectedVersion }],
    ['updateAnswers', { target: { type: 'alliance', id: ID }, answers: {}, expectedVersion }],
    ['updateAnswers', { target, answers: { [ID]: { value: 1, open: true } }, expectedVersion }],
    ['dismissNotice', { id: 'x' }],
    ['acceptTermsOfUse', { user: ID }]
  ])('refuses a malformed payload of %s', async (command, payload) => {
    expect(await post(command, payload)).toMatchObject({ status: 400, body: { type: 'failure' } });
    for (const method of Object.values(writer)) expect(method).not.toHaveBeenCalled();
  });

  it.each([
    { first_name: 'Ada', last_name: 'B' },
    { name: { en: 'A party' }, short_name: null }
  ])('asks for the names %o', async (names) => {
    writer.requestNameChange.mockResolvedValue({ type: 'locked' });
    expect(await post('requestNameChange', { ...target, names })).toMatchObject({ status: 200 });
    expect(writer.requestNameChange).toHaveBeenCalledWith({ ...target, names });
  });

  it('keeps of the nominations read only what the write compares', async () => {
    writer.setEntityNominations.mockResolvedValue({ type: 'refused', reason: 'changed' });
    const readFrom = [{ id: ID, updatedAt: 'v1', writable: true, electionName: 'Council' }];
    expect(await post('setEntityNominations', { target, nominations: [], readFrom })).toMatchObject({
      body: { type: 'success', data: { type: 'refused', reason: 'changed' } }
    });
    expect(writer.setEntityNominations).toHaveBeenCalledWith({
      target,
      nominations: [],
      readFrom: [{ id: ID, updatedAt: 'v1', writable: true }]
    });
  });

  it.each([{ type: 'answersLocked' }, { type: 'storageFull' }, { type: 'fileTooLarge', maxBytes: 1024 }])(
    'carries the refusal $type to the page',
    async (refusal) => {
      writer.updateAnswers.mockResolvedValue(refusal);
      const { body } = await post('updateAnswers', { target, answers: {}, expectedVersion });
      expect(await dataOrThrow(Promise.resolve(body))).toEqual(refusal);
    }
  );

  it('answers a failed write without its reason, and the page rejects', async () => {
    writer.acceptTermsOfUse.mockRejectedValue(new Error('secret'));
    const { status, body } = await post('acceptTermsOfUse', {});
    expect({ status, text: JSON.stringify(body) }).toEqual({
      status: 500,
      text: expect.not.stringContaining('secret')
    });
    await expect(dataOrThrow(Promise.resolve(body))).rejects.toThrow('500');
  });

  it('refuses a request with no session before it reads the body or makes a writer', async () => {
    locals.safeGetSession.mockResolvedValue({ session: null, user: null });
    const { request, status } = await post('dismissNotice', { id: ID });
    expect(status).toBe(401);
    expect(request.bodyUsed).toBe(false);
    expect(createDataWriter).not.toHaveBeenCalled();
  });

  it.each(['nothing', 'toString', '__proto__'])('answers 404 for %s', async (name) => {
    expect(await post(name, {})).toMatchObject({ status: 404 });
  });
});
